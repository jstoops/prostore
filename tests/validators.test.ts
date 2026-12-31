import {
  cartItemSchema,
  insertCartSchema,
  insertOrderItemSchema,
  insertOrderSchema,
  insertProductSchema,
  insertReviewSchema,
  paymentMethodSchema,
  paymentResultSchema,
  shippingAddressSchema,
  signInFormSchema,
  signUpFormSchema,
  updateProductSchema,
  updateProfileSchema,
  updateUserSchema,
} from '@/lib/validators';
import { address, cartItem, validProductInput } from './fixtures';

describe('insertProductSchema', () => {
  it('accepts a valid product and coerces stock', () => {
    const parsed = insertProductSchema.parse({
      ...validProductInput,
      stock: '8',
    });

    expect(parsed.stock).toBe(8);
    expect(parsed.price).toBe('59.99');
  });

  it('rejects short text, missing images, and non-currency prices', () => {
    const result = insertProductSchema.safeParse({
      ...validProductInput,
      name: 'Po',
      images: [],
      price: '10.555',
      banner: null,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toEqual(
        expect.arrayContaining([
          'Name must be at least 3 characters',
          'Product must have at least one image',
          'Price must have exactly two decimal places',
        ])
      );
    }
  });

  it('accepts whole-number prices and nullable banners', () => {
    expect(
      insertProductSchema.parse({ ...validProductInput, price: '10', banner: null })
        .price
    ).toBe('10');
  });
});

describe('updateProductSchema', () => {
  it('requires an id', () => {
    const result = updateProductSchema.safeParse(validProductInput);
    expect(result.success).toBe(false);

    expect(
      updateProductSchema.parse({ ...validProductInput, id: 'prod-1' }).id
    ).toBe('prod-1');
  });
});

describe('sign in and sign up schemas', () => {
  it('validates credentials', () => {
    expect(
      signInFormSchema.parse({ email: 'admin@example.com', password: '123456' })
    ).toEqual({ email: 'admin@example.com', password: '123456' });

    const invalid = signInFormSchema.safeParse({
      email: 'not-an-email',
      password: '123',
    });
    expect(invalid.success).toBe(false);
  });

  it('requires matching passwords on sign up', () => {
    const valid = signUpFormSchema.parse({
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'purple kettle walks north',
      confirmPassword: 'purple kettle walks north',
    });
    expect(valid.name).toBe('Jane Doe');

    const mismatch = signUpFormSchema.safeParse({
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'purple kettle walks north',
      confirmPassword: 'purple kettle walks south',
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues.map((issue) => issue.message)).toContain(
        "Passwords don't match"
      );
    }
  });
});

describe('cart schemas', () => {
  it('accepts a cart item and a cart', () => {
    const item = cartItem();
    expect(cartItemSchema.parse(item)).toEqual(item);

    expect(
      insertCartSchema.parse({
        items: [item],
        itemsPrice: '59.99',
        shippingPrice: '10.00',
        taxPrice: '9.00',
        totalPrice: '78.99',
        sessionCartId: 'session-1',
        userId: null,
      }).userId
    ).toBeNull();
  });

  it('rejects a quantity that is not whole and above zero, and a missing session cart id', () => {
    expect(cartItemSchema.safeParse(cartItem({ qty: -1 })).success).toBe(false);
    expect(cartItemSchema.safeParse(cartItem({ qty: 1.5 })).success).toBe(false);
    expect(cartItemSchema.safeParse(cartItem({ qty: 0 })).success).toBe(false);
    expect(
      insertCartSchema.safeParse({
        items: [cartItem()],
        itemsPrice: '59.99',
        shippingPrice: '10.00',
        taxPrice: '9.00',
        totalPrice: '78.99',
        sessionCartId: '',
      }).success
    ).toBe(false);
  });
});

describe('shipping and payment schemas', () => {
  it('accepts a shipping address and optional coordinates', () => {
    expect(shippingAddressSchema.parse({ ...address, lat: 30.2, lng: -97.7 })).toMatchObject(
      address
    );
    expect(shippingAddressSchema.safeParse({ ...address, city: 'A' }).success).toBe(
      false
    );
  });

  it('only allows configured payment methods', () => {
    expect(paymentMethodSchema.parse({ type: 'PayPal' })).toEqual({
      type: 'PayPal',
    });
    expect(paymentMethodSchema.parse({ type: 'Stripe' }).type).toBe('Stripe');
    expect(paymentMethodSchema.parse({ type: 'CashOnDelivery' }).type).toBe(
      'CashOnDelivery'
    );

    const invalid = paymentMethodSchema.safeParse({ type: 'Bitcoin' });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues.map((issue) => issue.message)).toContain(
        'Invalid payment method'
      );
    }

    expect(paymentMethodSchema.safeParse({ type: '' }).success).toBe(false);
  });
});

describe('order schemas', () => {
  it('accepts an order and an order item', () => {
    expect(
      insertOrderSchema.parse({
        userId: 'user-1',
        itemsPrice: '59.99',
        shippingPrice: '10.00',
        taxPrice: '9.00',
        totalPrice: '78.99',
        paymentMethod: 'PayPal',
        shippingAddress: address,
      }).userId
    ).toBe('user-1');

    expect(
      insertOrderItemSchema.parse({
        productId: 'prod-1',
        slug: 'polo-shirt',
        image: '/images/p1.jpg',
        name: 'Polo Shirt',
        price: '59.99',
        qty: 1,
      }).qty
    ).toBe(1);
  });

  it('rejects an unknown payment method', () => {
    const result = insertOrderSchema.safeParse({
      userId: 'user-1',
      itemsPrice: '59.99',
      shippingPrice: '10.00',
      taxPrice: '9.00',
      totalPrice: '78.99',
      paymentMethod: 'Bitcoin',
      shippingAddress: address,
    });
    expect(result.success).toBe(false);
  });
});

describe('payment, profile, and review schemas', () => {
  it('requires PayPal payment result fields', () => {
    expect(
      paymentResultSchema.parse({
        id: 'pay-1',
        status: 'COMPLETED',
        email_address: 'buyer@example.com',
        pricePaid: '59.99',
      }).status
    ).toBe('COMPLETED');
  });

  it('validates profile and admin user updates', () => {
    expect(updateProfileSchema.parse({ name: 'Jane', email: 'j@example.com' }).name).toBe(
      'Jane'
    );
    expect(updateProfileSchema.safeParse({ name: 'Ja', email: 'ab' }).success).toBe(
      false
    );

    expect(
      updateUserSchema.parse({
        name: 'Jane',
        email: 'jane@example.com',
        id: 'user-1',
        role: 'admin',
      }).role
    ).toBe('admin');
    expect(
      updateUserSchema.safeParse({
        name: 'Jane',
        email: 'jane@example.com',
        id: '',
        role: '',
      }).success
    ).toBe(false);
  });

  it('limits ratings to integers from 1 through 5', () => {
    const base = {
      title: 'Great',
      description: 'Loved it',
      productId: 'prod-1',
      userId: 'user-1',
    };

    expect(insertReviewSchema.parse({ ...base, rating: '4' }).rating).toBe(4);
    expect(insertReviewSchema.safeParse({ ...base, rating: 0 }).success).toBe(false);
    expect(insertReviewSchema.safeParse({ ...base, rating: 6 }).success).toBe(false);
    expect(insertReviewSchema.safeParse({ ...base, rating: 3.5 }).success).toBe(false);
    expect(insertReviewSchema.safeParse({ ...base, title: 'No' }).success).toBe(false);
  });
});

describe('limits of what is stored', () => {
  const x = (length: number) => 'x'.repeat(length);
  const review = { title: 'Good', description: 'Good', productId: 'p', userId: 'u', rating: 5 };
  const user = { id: 'u', name: 'Jane', email: 'jane@example.com', role: 'user' };
  const signUp = {
    name: 'Jane Doe',
    email: 'jane@example.com',
    password: 'purple kettle walks north',
    confirmPassword: 'purple kettle walks north',
  };

  it.each<[string, { safeParse: (v: unknown) => { success: boolean } }, object, unknown, unknown]>([
    ['name', insertProductSchema, validProductInput, x(200), x(201)],
    ['slug', insertProductSchema, validProductInput, x(200), x(201)],
    ['category', insertProductSchema, validProductInput, x(100), x(101)],
    ['brand', insertProductSchema, validProductInput, x(100), x(101)],
    ['description', insertProductSchema, validProductInput, x(5000), x(5001)],
    ['price', insertProductSchema, validProductInput, '9999999999.99', '10000000000'],
    ['price', insertProductSchema, validProductInput, '0', '-1'],
    ['stock', insertProductSchema, validProductInput, 0, -1],
    ['stock', insertProductSchema, validProductInput, 1_000_000, 1_000_001],
    ['stock', insertProductSchema, validProductInput, '5', 1.5],
    ['images', insertProductSchema, validProductInput, Array(10).fill('/a.jpg'), Array(11).fill('/a.jpg')],
    ['images', insertProductSchema, validProductInput, ['https://utfs.io/f/a'], ['https://other.example/a']],
    ['images', insertProductSchema, validProductInput, ['/a.jpg'], ['//other.example/a']],
    ['images', insertProductSchema, validProductInput, ['/a.jpg'], ['/\\other.example/a']],
    ['images', insertProductSchema, validProductInput, ['/a.jpg'], ['http://utfs.io/f/a']],
    ['images', insertProductSchema, validProductInput, ['/a.jpg'], ['javascript:alert(1)']],
    ['images', insertProductSchema, validProductInput, ['/a.jpg'], ['a.jpg']],
    ['images', insertProductSchema, validProductInput, ['/' + x(499)], ['/' + x(500)]],
    ['banner', insertProductSchema, validProductInput, '/a.jpg', 'https://other.example/a'],
    ['fullName', shippingAddressSchema, address, x(100), x(101)],
    ['streetAddress', shippingAddressSchema, address, x(200), x(201)],
    ['city', shippingAddressSchema, address, x(100), x(101)],
    ['postalCode', shippingAddressSchema, address, x(20), x(21)],
    ['country', shippingAddressSchema, address, x(100), x(101)],
    ['lat', shippingAddressSchema, address, -90, 91],
    ['lng', shippingAddressSchema, address, 180, -181],
    ['title', insertReviewSchema, review, x(100), x(101)],
    ['description', insertReviewSchema, review, x(2000), x(2001)],
    ['name', updateUserSchema, user, x(100), x(101)],
    ['role', updateUserSchema, user, 'admin', 'owner'],
    ['name', signUpFormSchema, signUp, 'Jane ' + x(95), 'Jane ' + x(96)],
    ['email', signUpFormSchema, signUp, 'j@example.com', x(64) + '@' + `${x(60)}.`.repeat(4) + 'com'],
    ['password', signInFormSchema, signUp, x(1000), x(1001)],
  ])('%s', (field, schema, valid, last, tooFar) => {
    expect(schema.safeParse({ ...valid, [field]: last }).success).toBe(true);
    expect(schema.safeParse({ ...valid, [field]: tooFar }).success).toBe(false);
  });
});
