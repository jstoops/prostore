jest.mock('@/db/prisma', () => ({
  prisma: {
    order: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    product: { count: jest.fn(), findMany: jest.fn() },
    cart: { update: jest.fn() },
    user: { count: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  },
}));

jest.mock('@/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/actions/cart.actions', () => ({
  getMyCart: jest.fn(),
}));

jest.mock('@/lib/users', () => ({
  getUserById: jest.fn(),
}));

jest.mock('@/lib/paypal', () => ({
  paypal: {
    createOrder: jest.fn(),
    capturePayment: jest.fn(),
  },
}));

jest.mock('@/email', () => ({
  sendPurchaseReceipt: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  redirect: jest.fn(),
}));

jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

jest.mock('next/dist/client/components/redirect-error', () => ({
  isRedirectError: jest.fn(() => false),
}));

jest.mock('@/lib/stock', () => ({
  ...jest.requireActual('@/lib/stock'),
  releaseOrder: jest.fn(),
}));

import { auth } from '@/auth';
import { prisma } from '@/db/prisma';
import { sendPurchaseReceipt } from '@/email';
import { getMyCart } from '@/lib/actions/cart.actions';
import {
  approvePayPalOrder,
  createOrder,
  createPayPalOrder,
  deleteOrder,
  deliverOrder,
  getAllOrders,
  getMyOrders,
  getOrderById,
  getOrderSummary,
  updateOrderToPaidCOD,
} from '@/lib/actions/order.actions';
import { calcPrice } from '@/lib/cart';
import { paypal } from '@/lib/paypal';
import { updateOrderToPaid } from '@/lib/orders';
import { releaseOrder } from '@/lib/stock';
import { getUserById } from '@/lib/users';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { revalidatePath } from 'next/cache';
import { address, cartItem, productRecord } from './fixtures';

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_ID = '22222222-2222-4222-8222-222222222222';

const cart = {
  id: 'cart-1',
  items: [cartItem()],
  itemsPrice: '59.99',
  shippingPrice: '10.00',
  taxPrice: '9.00',
  totalPrice: '78.99',
};

const buyer = {
  id: 'user-1',
  address,
  paymentMethod: 'PayPal',
};

const orderRecord = {
  id: ORDER_ID,
  isPaid: false,
  isDelivered: false,
  paymentMethod: 'PayPal',
  totalPrice: '78.99',
  createdAt: new Date(),
  cancelledAt: null,
  stockTaken: false,
  paymentResult: { id: 'PAY-1', status: '', email_address: '', pricePaid: '0' },
  shippingAddress: address,
  orderitems: [
    { productId: 'prod-1', qty: 2 },
    { productId: 'prod-2', qty: 1 },
  ],
  user: { name: 'Jane', email: 'jane@example.com' },
};

const captured = {
  status: 'COMPLETED',
  amount: { value: '78.99', currency_code: 'USD' },
};

const captureOf = (one: unknown) => ({
  id: 'PAY-1',
  status: 'COMPLETED',
  payer: { email_address: 'jane@example.com' },
  purchase_units: [{ payments: { captures: [one] } }],
});
const capture = captureOf(captured);

// Who may do what is in access.test.ts. These run as an admin
beforeEach(() => {
  (auth as jest.Mock).mockResolvedValue({ user: { id: 'user-1' } });
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: 'admin' });
});

describe('createOrder', () => {
  beforeEach(() => {
    (isRedirectError as unknown as jest.Mock).mockReturnValue(false);
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'user-1' } });
    (getMyCart as jest.Mock).mockResolvedValue(cart);
    (getUserById as jest.Mock).mockResolvedValue(buyer);
    (prisma.product.findMany as jest.Mock).mockResolvedValue([productRecord()]);
  });

  it('requires a session and a user id', async () => {
    (auth as jest.Mock).mockResolvedValue(null);
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: 'User is not authenticated',
    });

    (auth as jest.Mock).mockResolvedValue({ user: {} });
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: 'User not found',
    });
  });

  it('sends shoppers back when checkout data is incomplete', async () => {
    (getMyCart as jest.Mock).mockResolvedValue({ ...cart, items: [] });
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: 'Your cart is empty',
      redirectTo: '/cart',
    });

    (getMyCart as jest.Mock).mockResolvedValue(undefined);
    await expect(createOrder()).resolves.toMatchObject({ redirectTo: '/cart' });

    (getMyCart as jest.Mock).mockResolvedValue(cart);
    (getUserById as jest.Mock).mockResolvedValue({ ...buyer, address: null });
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: 'No shipping address',
      redirectTo: '/shipping-address',
    });

    (getUserById as jest.Mock).mockResolvedValue({ ...buyer, paymentMethod: '' });
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: 'No payment method',
      redirectTo: '/payment-method',
    });
  });

  it('creates the order, copies cart lines, and clears the cart', async () => {
    const tx = {
      order: { create: jest.fn().mockResolvedValue({ id: ORDER_ID }) },
      orderItem: { create: jest.fn().mockResolvedValue({}) },
      cart: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      product: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (client: typeof tx) => unknown) =>
      fn(tx)
    );

    await expect(createOrder()).resolves.toEqual({
      success: true,
      message: 'Order created',
      redirectTo: `/order/${ORDER_ID}`,
    });

    expect(tx.order.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        paymentMethod: 'PayPal',
        itemsPrice: '59.99',
        shippingPrice: '10.00',
        taxPrice: '9.00',
        totalPrice: '78.99',
        shippingAddress: address,
      }),
    });
    expect(tx.orderItem.create).toHaveBeenCalledWith({
      data: { ...cartItem(), price: '59.99', orderId: ORDER_ID },
    });
    expect(tx.cart.updateMany).toHaveBeenCalledWith({
      where: { id: 'cart-1', totalPrice: '78.99' },
      data: {
        items: [],
        totalPrice: 0,
        taxPrice: 0,
        shippingPrice: 0,
        itemsPrice: 0,
      },
    });
  });

  it('takes names and pictures from the products, not the cart', async () => {
    const tx = {
      order: { create: jest.fn().mockResolvedValue({ id: ORDER_ID }) },
      orderItem: { create: jest.fn() },
      cart: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      product: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(tx));
    (getMyCart as jest.Mock).mockResolvedValue({
      ...cart,
      items: [cartItem({ name: 'Free', slug: 'x', image: '/x.jpg' })],
    });

    await expect(createOrder()).resolves.toMatchObject({ success: true });
    expect(tx.orderItem.create).toHaveBeenCalledWith({
      data: { ...cartItem(), orderId: ORDER_ID },
    });
  });

  // Each saved cart and product differ, so the shopper must see the new cart
  // before an order is made
  it.each([
    ['a price', cartItem({ price: '0.01' }), {}, [cartItem()]],
    ['a quantity above the stock', cartItem({ qty: 9 }), {}, [cartItem({ qty: 5 })]],
    ['nothing in stock', cartItem(), { stock: 0 }, []],
    ['stock below zero', cartItem(), { stock: -1 }, []],
    ['a negative quantity', cartItem({ qty: -1 }), {}, []],
    ['a part of a product', cartItem({ qty: 0.5 }), {}, []],
    ['a deleted product', cartItem({ productId: 'gone' }), {}, []],
  ])('updates the cart and makes no order for %s', async (_what, saved, product, items) => {
    const prices = calcPrice([saved]);
    (getMyCart as jest.Mock).mockResolvedValue({ ...cart, items: [saved], ...prices });
    (prisma.product.findMany as jest.Mock).mockResolvedValue([productRecord(product)]);

    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: expect.stringContaining('your cart was updated'),
      redirectTo: '/cart',
    });
    expect(prisma.cart.update).toHaveBeenCalledWith({
      where: { id: 'cart-1' },
      data: { items, ...calcPrice(items) },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('makes no order when the total shown is not the total of the lines', async () => {
    (getMyCart as jest.Mock).mockResolvedValue({ ...cart, totalPrice: '1.00' });
    await expect(createOrder()).resolves.toMatchObject({ redirectTo: '/cart' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('sends the shopper to their orders when the cart was just ordered, and rethrows redirects', async () => {
    const tx = { cart: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) } };
    (prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(tx));
    await expect(createOrder()).resolves.toEqual({
      success: false,
      message: expect.stringContaining('just ordered'),
      redirectTo: '/user/orders',
    });

    const redirectError = new Error('NEXT_REDIRECT');
    (isRedirectError as unknown as jest.Mock).mockReturnValue(true);
    (getUserById as jest.Mock).mockRejectedValue(redirectError);
    await expect(createOrder()).rejects.toBe(redirectError);

    (isRedirectError as unknown as jest.Mock).mockReturnValue(false);
    (getUserById as jest.Mock).mockResolvedValue({ ...buyer, paymentMethod: 'Bitcoin' });
    await expect(createOrder()).resolves.toMatchObject({
      success: false,
      message: expect.stringContaining('Invalid payment method'),
    });
  });
});

describe('PayPal orders', () => {
  it('loads an order with its items, without the payment', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    await expect(getOrderById(ORDER_ID)).resolves.toMatchObject({ id: ORDER_ID });
    expect(prisma.order.findFirst).toHaveBeenCalledWith({
      where: { id: ORDER_ID },
      omit: { userId: true, paymentResult: true, stockTaken: true },
      include: { orderitems: true },
    });

    (prisma.order.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(getOrderById(MISSING_ID)).resolves.toBeNull();
  });

  it('creates a PayPal order and stores the id', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-1' });
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    await expect(createPayPalOrder(ORDER_ID)).resolves.toEqual({
      success: true,
      message: 'Item order created successfully',
      data: 'PAY-1',
    });
    expect(paypal.createOrder).toHaveBeenCalledWith(78.99);
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: ORDER_ID, isPaid: false, cancelledAt: null },
      data: {
        paymentResult: { id: 'PAY-1', email_address: '', status: '', pricePaid: '0' },
      },
    });
  });

  // The browser may send no id, and Prisma then matches any order
  it('changes only the order that was found, whatever id was sent', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-1' });
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    await createPayPalOrder(undefined as unknown as string);

    expect((prisma.order.updateMany as jest.Mock).mock.calls[0][0].where).toEqual({
      id: ORDER_ID,
      isPaid: false,
      cancelledAt: null,
    });
  });

  it('reports a missing order or a PayPal failure', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(createPayPalOrder(MISSING_ID)).resolves.toEqual({
      success: false,
      message: 'Order not found',
    });

    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.createOrder as jest.Mock).mockRejectedValue(new Error('paypal down'));
    await expect(createPayPalOrder(ORDER_ID)).resolves.toEqual({
      success: false,
      message: 'Something went wrong. Please try again',
    });
  });

  it('captures a completed PayPal payment and marks the order paid', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.capturePayment as jest.Mock).mockResolvedValue(capture);
    const tx = {
      product: { update: jest.fn().mockResolvedValue({}) },
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (client: typeof tx) => unknown) =>
      fn(tx)
    );

    await expect(
      approvePayPalOrder(ORDER_ID, { orderID: 'PAY-1' })
    ).resolves.toEqual({ success: true, message: 'Your order has been paid' });

    expect(tx.product.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'prod-1' },
      data: { stock: { increment: -2 } },
    });
    expect(tx.product.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'prod-2' },
      data: { stock: { increment: -1 } },
    });
    expect(tx.order.updateMany).toHaveBeenCalledWith({
      where: { id: ORDER_ID, isPaid: false, cancelledAt: null },
      data: {
        isPaid: true,
        paidAt: expect.any(Date),
        paymentResult: {
          id: 'PAY-1',
          status: 'COMPLETED',
          email_address: 'jane@example.com',
          pricePaid: '78.99',
        },
        stockTaken: true,
      },
    });
    expect(sendPurchaseReceipt).toHaveBeenCalledWith({
      order: expect.objectContaining({ id: ORDER_ID }),
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/order/${ORDER_ID}`);
  });

  it('takes no money unless the payment is the one kept on an unpaid PayPal order', async () => {
    const approve = (id = 'PAY-1') => approvePayPalOrder(ORDER_ID, { orderID: id });
    const find = prisma.order.findFirst as jest.Mock;

    find.mockResolvedValue(null);
    await expect(approve()).resolves.toEqual({ success: false, message: 'Order not found' });

    find.mockResolvedValue(orderRecord);
    await expect(approve('OTHER')).resolves.toMatchObject({
      message: expect.stringContaining('out of date'),
    });

    find.mockResolvedValue({ ...orderRecord, paymentResult: null });
    await expect(approve(undefined as unknown as string)).resolves.toMatchObject({ success: false });

    find.mockResolvedValue({ ...orderRecord, isPaid: true });
    await expect(approve()).resolves.toEqual({
      success: false,
      message: 'Order is already paid',
    });

    find.mockResolvedValue({ ...orderRecord, paymentMethod: 'Stripe' });
    await expect(approve()).resolves.toMatchObject({ success: false });

    expect(paypal.capturePayment).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['nothing', null],
    ['another payment', { ...capture, id: 'OTHER' }],
    ['a payment that is not completed', { ...capture, status: 'PENDING' }],
    ['no capture', { ...capture, purchase_units: [] }],
    ['money that is still pending', captureOf({ ...captured, status: 'PENDING' })],
    [
      'a smaller amount',
      captureOf({ ...captured, amount: { value: '0.01', currency_code: 'USD' } }),
    ],
    [
      'another currency',
      captureOf({ ...captured, amount: { value: '78.99', currency_code: 'JPY' } }),
    ],
    ['no amount', captureOf({ status: 'COMPLETED' })],
  ])('does not mark the order paid for %s, and logs it', async (_what, answer) => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.capturePayment as jest.Mock).mockResolvedValue(answer);

    await expect(approvePayPalOrder(ORDER_ID, { orderID: 'PAY-1' })).resolves.toMatchObject({
      success: false,
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      'PayPal payment not used:',
      'PAY-1',
      'order:',
      ORDER_ID,
      expect.any(Error)
    );
  });

  it('starts no PayPal payment for an order that is paid or paid another way', async () => {
    for (const change of [{ isPaid: true }, { paymentMethod: 'CashOnDelivery' }]) {
      (prisma.order.findFirst as jest.Mock).mockResolvedValue({ ...orderRecord, ...change });
      await expect(createPayPalOrder(ORDER_ID)).resolves.toMatchObject({ success: false });
    }
    expect(paypal.createOrder).not.toHaveBeenCalled();

    // Paid while PayPal was answering
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-2' });
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    await expect(createPayPalOrder(ORDER_ID)).resolves.toEqual({
      success: false,
      message: 'Order is already paid or cancelled',
    });
  });

  it('takes no PayPal payment after 24 hours, or for a cancelled order', async () => {
    const hour = 60 * 60 * 1000;
    const find = prisma.order.findFirst as jest.Mock;
    const ended = { success: false, message: 'The time to pay this order has ended' };

    for (const change of [
      { createdAt: new Date(Date.now() - 24.1 * hour) },
      { cancelledAt: new Date() },
    ]) {
      find.mockResolvedValue({ ...orderRecord, ...change });
      await expect(createPayPalOrder(ORDER_ID)).resolves.toEqual(ended);
      await expect(approvePayPalOrder(ORDER_ID, { orderID: 'PAY-1' })).resolves.toEqual(ended);
    }
    expect(paypal.createOrder).not.toHaveBeenCalled();
    expect(paypal.capturePayment).not.toHaveBeenCalled();

    find.mockResolvedValue({ ...orderRecord, createdAt: new Date(Date.now() - 23.9 * hour) });
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-2' });
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    await expect(createPayPalOrder(ORDER_ID)).resolves.toMatchObject({ success: true });
  });
});

describe('updateOrderToPaid', () => {
  it('throws when the order is missing, already paid, or disappears after payment', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValueOnce(null);
    await expect(updateOrderToPaid({ orderId: MISSING_ID })).rejects.toThrow('Order not found');

    (prisma.order.findFirst as jest.Mock).mockResolvedValueOnce({ ...orderRecord, isPaid: true });
    await expect(updateOrderToPaid({ orderId: ORDER_ID })).rejects.toThrow(
      'Order is already paid'
    );

    (prisma.order.findFirst as jest.Mock)
      .mockResolvedValueOnce(orderRecord)
      .mockResolvedValueOnce(null);
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (client: {
      product: { update: jest.Mock };
      order: { updateMany: jest.Mock };
    }) => unknown) =>
      fn({
        product: { update: jest.fn() },
        order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      })
    );
    await expect(updateOrderToPaid({ orderId: ORDER_ID })).rejects.toThrow('Order not found');
    expect(sendPurchaseReceipt).not.toHaveBeenCalled();
  });

  const payment = { id: 'ch_1', status: 'COMPLETED', email_address: '', pricePaid: '78.99' };

  it('never looks for an order without a valid id', async () => {
    for (const id of [undefined, '', 'abc']) {
      await expect(updateOrderToPaid({ orderId: id as string })).rejects.toThrow('Order not found');
    }
    expect(prisma.order.findFirst).not.toHaveBeenCalled();
  });

  it('accepts the same payment twice, and refuses a second one', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue({
      ...orderRecord,
      isPaid: true,
      paymentResult: payment,
    });
    const paid = { orderId: ORDER_ID, currency: 'usd', paymentResult: payment };
    await expect(updateOrderToPaid(paid)).resolves.toBeUndefined();
    await expect(
      updateOrderToPaid({ ...paid, paymentResult: { ...payment, id: 'ch_2' } })
    ).rejects.toThrow('Order is already paid');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('takes no stock when another payment arrives first', async () => {
    (prisma.order.findFirst as jest.Mock)
      .mockResolvedValueOnce(orderRecord)
      .mockResolvedValueOnce({ ...orderRecord, isPaid: true, paymentResult: { id: 'ch_other' } });
    const tx = {
      product: { update: jest.fn() },
      order: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(tx));

    await expect(
      updateOrderToPaid({ orderId: ORDER_ID, currency: 'usd', paymentResult: payment })
    ).rejects.toThrow('Order is already paid');
    expect(tx.product.update).not.toHaveBeenCalled();
    expect(sendPurchaseReceipt).not.toHaveBeenCalled();
  });

  it('only lets an admin mark cash orders as paid', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(orderRecord);
    await expect(updateOrderToPaidCOD(ORDER_ID)).resolves.toEqual({
      success: false,
      message: 'Only cash on delivery orders can be marked as paid',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('marks a cash order paid without a payment result', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue({
      ...orderRecord,
      paymentMethod: 'CashOnDelivery',
    });
    const tx = {
      product: { update: jest.fn().mockResolvedValue({}) },
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (client: typeof tx) => unknown) =>
      fn(tx)
    );

    await expect(updateOrderToPaidCOD(ORDER_ID)).resolves.toEqual({
      success: true,
      message: 'Order marked as paid',
    });
    expect(tx.order.updateMany).toHaveBeenCalledWith({
      where: { id: ORDER_ID, isPaid: false, cancelledAt: null },
      data: {
        isPaid: true,
        paidAt: expect.any(Date),
        paymentResult: undefined,
        stockTaken: true,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/order/${ORDER_ID}`);

    (prisma.order.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(updateOrderToPaidCOD(MISSING_ID)).resolves.toEqual({
      success: false,
      message: 'Order not found',
    });
  });
});

describe('order queries and fulfillment', () => {
  it('returns the current user orders', async () => {
    (auth as jest.Mock).mockResolvedValue(null);
    await expect(getMyOrders({ page: 1 })).rejects.toThrow('User is not authenticated');

    (auth as jest.Mock).mockResolvedValue({ user: { id: 'user-1' } });
    (prisma.order.findMany as jest.Mock).mockResolvedValue([{ id: ORDER_ID }]);
    (prisma.order.count as jest.Mock).mockResolvedValue(13);

    await expect(getMyOrders({ page: 2, limit: 10 })).resolves.toEqual({
      data: [{ id: ORDER_ID }],
      totalPages: 2,
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      select: {
        id: true,
        createdAt: true,
        totalPrice: true,
        isPaid: true,
        paidAt: true,
        isDelivered: true,
        deliveredAt: true,
        cancelledAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      skip: 10,
    });
  });

  it('summarizes sales for the admin overview', async () => {
    (prisma.order.count as jest.Mock).mockResolvedValue(4);
    (prisma.product.count as jest.Mock).mockResolvedValue(8);
    (prisma.user.count as jest.Mock).mockResolvedValue(3);
    (prisma.order.aggregate as jest.Mock).mockResolvedValue({ _sum: { totalPrice: 120 } });
    (prisma.$queryRaw as jest.Mock).mockResolvedValue([
      { month: '01/24', totalSales: 100 },
      { month: '02/24', totalSales: '20.5' },
    ]);
    (prisma.order.findMany as jest.Mock).mockResolvedValue([{ id: ORDER_ID }]);

    await expect(getOrderSummary()).resolves.toEqual({
      ordersCount: 4,
      productsCount: 8,
      usersCount: 3,
      totalSales: { _sum: { totalPrice: 120 } },
      latestSales: [{ id: ORDER_ID }],
      salesData: [
        { month: '01/24', totalSales: 100 },
        { month: '02/24', totalSales: 20.5 },
      ],
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        totalPrice: true,
        user: { select: { name: true } },
      },
      take: 6,
    });
  });

  it('searches and pages all orders', async () => {
    (prisma.order.findMany as jest.Mock).mockResolvedValue([{ id: ORDER_ID }]);
    (prisma.order.count as jest.Mock).mockResolvedValue(5);

    await expect(getAllOrders({ page: 1, query: 'Jane', limit: 2 })).resolves.toEqual({
      data: [{ id: ORDER_ID }],
      totalPages: 3,
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: { user: { name: { contains: 'Jane', mode: 'insensitive' } } },
      orderBy: { createdAt: 'desc' },
      take: 2,
      skip: 0,
      select: {
        id: true,
        createdAt: true,
        totalPrice: true,
        isPaid: true,
        paidAt: true,
        isDelivered: true,
        deliveredAt: true,
        cancelledAt: true,
        user: { select: { name: true } },
      },
    });

    await getAllOrders({ page: 2, query: 'all' });
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, take: 12, skip: 12 })
    );
  });

  it('deletes an order', async () => {
    (prisma.order.delete as jest.Mock).mockResolvedValue({});
    await expect(deleteOrder(ORDER_ID)).resolves.toEqual({
      success: true,
      message: 'Order deleted successfully',
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/orders');

    expect(releaseOrder).toHaveBeenCalledWith(ORDER_ID);

    (prisma.order.delete as jest.Mock).mockRejectedValue(new Error('cannot delete'));
    await expect(deleteOrder(ORDER_ID)).resolves.toEqual({
      success: false,
      message: 'Something went wrong. Please try again',
    });
  });

  it('marks a paid order delivered', async () => {
    (prisma.order.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(deliverOrder(MISSING_ID)).resolves.toEqual({
      success: false,
      message: 'Order not found',
    });

    (prisma.order.findFirst as jest.Mock).mockResolvedValue({ ...orderRecord, isPaid: false });
    await expect(deliverOrder(ORDER_ID)).resolves.toEqual({
      success: false,
      message: 'Order is not paid',
    });

    (prisma.order.findFirst as jest.Mock).mockResolvedValue({ ...orderRecord, isPaid: true });
    (prisma.order.update as jest.Mock).mockResolvedValue({});
    await expect(deliverOrder(ORDER_ID)).resolves.toEqual({
      success: true,
      message: 'Order has been marked delivered',
    });
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: ORDER_ID },
      data: { isDelivered: true, deliveredAt: expect.any(Date) },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/order/${ORDER_ID}`);
  });
});
