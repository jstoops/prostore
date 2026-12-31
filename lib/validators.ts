import { z } from 'zod';
import { formatNumberWithDecimal } from './utils';
import { PAYMENT_METHODS, USER_ROLES } from './constants';
import { isShopImage, MAX_IMAGES } from './images';
import {
  isEasyPassword,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
} from './password';

// Text that is stored, with a limit on its length
const text = (label: string, min: number, max: number) =>
  z
    .string()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const currency = z
  .string()
  .refine(
    (value) => /^\d+(\.\d{2})?$/.test(formatNumberWithDecimal(Number(value))),
    'Price must have exactly two decimal places'
  )
  // What the database can hold
  .refine((value) => !(Number(value) >= 10 ** 10), 'Price is too high');

const picture = z
  .string()
  .max(500, 'Image address is too long')
  .refine(isShopImage, 'Image must be uploaded to the shop');

// Schema for inserting products
export const insertProductSchema = z.object({
  name: text('Name', 3, 200),
  slug: text('Slug', 3, 200),
  category: text('Category', 3, 100),
  brand: text('Brand', 3, 100),
  description: text('Description', 3, 5000),
  // <number> is the type the forms give it, which would be unknown otherwise
  stock: z.coerce
    .number<number>()
    .int('Stock must be a whole number')
    .min(0, "Stock can't be below 0")
    .max(1_000_000, 'Stock is too high'),
  images: z
    .array(picture)
    .min(1, 'Product must have at least one image')
    .max(MAX_IMAGES, `Product can have at most ${MAX_IMAGES} images`),
  isFeatured: z.boolean(),
  banner: picture.nullable(),
  price: currency,
});

// Schema for updating products
export const updateProductSchema = insertProductSchema.extend({
  id: z.string().min(1, 'Id is required'),
});

// Schema for signing users in. The rules for new passwords aren't here, since
// older accounts may have been made with other ones
export const signInFormSchema = z.object({
  email: z.string().max(254, 'Email is too long').email('Invalid email address'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(1000, 'Password is too long'),
});

// Schema for signing up a user
export const signUpFormSchema = z
  .object({
    name: text('Name', 3, 100),
    email: z.string().max(254, 'Email is too long').email('Invalid email address'),
    password: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters`
      )
      .refine(
        (value) =>
          new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES,
        'Password is too long'
      ),
    confirmPassword: z.string().max(1000, 'Password is too long'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })
  .refine(
    (data) =>
      !isEasyPassword(data.password, [data.name, data.email.split('@')[0]]),
    {
      message: 'This password is easy to guess. Please choose another one',
      path: ['password'],
    }
  );

// Cart Schemas
export const productIdSchema = z.string().min(1, 'Product is required');

export const cartItemSchema = z.object({
  productId: productIdSchema,
  name: z.string().min(1, 'Name is required'),
  slug: z.string().min(1, 'Slug is required'),
  qty: z.number().int().positive('Quantity must be a positive number'),
  image: z.string().min(1, 'Image is required'),
  price: currency,
});

export const insertCartSchema = z.object({
  items: z.array(cartItemSchema),
  itemsPrice: currency,
  totalPrice: currency,
  shippingPrice: currency,
  taxPrice: currency,
  sessionCartId: z.string().min(1, 'Session cart id is required'),
  userId: z.string().optional().nullable(),
});

// Schema for the shipping address
export const shippingAddressSchema = z.object({
  fullName: text('Name', 3, 100),
  streetAddress: text('Address', 3, 200),
  city: text('City', 3, 100),
  postalCode: text('Postal code', 3, 20),
  country: text('Country', 3, 100),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

// Schema for payment method
export const paymentMethodSchema = z
  .object({
    type: z.string().min(1, 'Payment method is required'),
  })
  .refine((data) => PAYMENT_METHODS.includes(data.type), {
    path: ['type'],
    message: 'Invalid payment method',
  });

// Schema for inserting order
export const insertOrderSchema = z.object({
  userId: z.string().min(1, 'User is required'),
  itemsPrice: currency,
  shippingPrice: currency,
  taxPrice: currency,
  totalPrice: currency,
  paymentMethod: z.string().refine((data) => PAYMENT_METHODS.includes(data), {
    message: 'Invalid payment method',
  }),
  shippingAddress: shippingAddressSchema,
});

// Schema for inserting an order item
export const insertOrderItemSchema = z.object({
  productId: z.string(),
  slug: z.string(),
  image: z.string(),
  name: z.string(),
  price: currency,
  qty: z.number().int().positive(),
});

// Schema for the PayPal paymentResult
export const paymentResultSchema = z.object({
  id: z.string(),
  status: z.string(),
  email_address: z.string(),
  pricePaid: z.string(),
});

// Schema for updating the user profile
export const updateProfileSchema = z.object({
  name: text('Name', 3, 100),
  email: text('Email', 3, 254),
});

// Schema to update users
export const updateUserSchema = updateProfileSchema.extend({
  id: z.string().min(1, 'ID is required'),
  role: z
    .string()
    .refine((role) => USER_ROLES.includes(role), 'Invalid role'),
});

// Schema to insert reviews
export const insertReviewSchema = z.object({
  title: text('Title', 3, 100),
  description: text('Description', 3, 2000),
  productId: z.string().min(1, 'Product is required'),
  userId: z.string().min(1, 'User is required'),
  rating: z.coerce
    .number<number>()
    .int()
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating must be at most 5'),
});
