Use Next 15, React 19, TypeScript, PostgreSQL and Prisma to build a real-world ecommerce website
Code: https://github.com/bradtraversy/prostore

#Tech Stack
- Next.js 15 / React 19: may need to use --legacy-peer-deps if 3rd-party libs not compatible yet
- PostgreSQL: Vercel offers DBs managed by Neon, generous free tier
- Prisma ORM: TypeScript-friendly ORM and works with most DBs like Postgres on Neon, PlanetScale, other Cloud DB providers, local DBs, etc. just change URL in .env
- TypeScript, ESLint & Zod: type-safe programming and Zod schemas for validating data before saving to DB
- ShadCN UI: pick and choose components to use, Tailwind CSS under-the-hood
- Next Auth: will setup local email password auth using bcrypt, easy to add magiclink and Google auth providers
- React Hook Form: handle form state, validation, submission, works with Zod schemas to automatically handle validation
- Jest Testing: unit testing for PayPal API to validate tokens and payment
- Vercel Deployment

#Premium Docs
- Open in seperate VSCode window and right-click->open with Markdown Preview, or Markdown Preview Enahance if extension is installed

#Tools
- VSCode for IDE
- Node.js and npm (Node Package Manager) installed
- Git for version control and deployment (Vercel import from GitHub)
- React Developer Tools browser extension
- Fake Filler browser extension
VSCode extensions:
- Prettier - Code formatter (settings: format on save checked and change Editor: Default Formatter to Prettier)
- ESLint - linter to help write cleaner code and stick to style guide, Next.js will enable when installing next.js
- Prisma - for schema highlighting
- Simple React Snippets (instead of ES7 React/Redux/GraphQL/React-Native/JS snippets)
- Tailwind CSS IntelliSense
- JavaScript (ES6) code snippets - for code blocks and trycatch, optional
- Markdown Preview Enhance - for more readable documentaiton

#Dependencies
next.js - Use npx create-next-app@latest projectname command. URL: https://nextjs.org/docs
NextAuth.js - authentication for Next.js. URL: https://next-auth.js.org/
shadcn/ui - UI components for your apps made with Tailwind CSS, open source. URL: https://ui.shadcn.com/
lucide-react - lucide icon library for react applications. URL: https://lucide.dev/guide/packages/lucide-react
next-themes - an abstraction for themes in your React app. URL: https://github.com/pacocoursey/next-themes
Zod - TypeScript-first schema validation with static type inference. URL: https://zod.dev/
@neondatabase/serverless - Provides a low-level connection interface to interact with the Neon serverless PostgreSQL database using WebSockets. That's why we're also installing the websockets package. This adapter allows us to connect directly to Neon in serverless environments, such as Vercel or Netlify, where maintaining persistent connections to a database can be challenging. URL: https://github.com/neondatabase/serverless
@prisma/adapter-neon - This is an adapter specifically for Prisma to ensure Prisma can operate smoothly with Neon in serverless environments. Prisma by default assumes traditional database connections (over TCP), so this adapter adapts Prisma’s behavior to Neon’s serverless infrastructure, which uses WebSockets and connection pooling. URL: https://github.com/prisma/prisma
ws - This is a WebSocket library used by the Neon adapter to establish and manage connections to the Neon serverless database. URL: https://github.com/websockets/ws
@types/ws - This package contains type definitions for ws (https://github.com/websockets/ws). URL: https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/ws
bufferutil - what makes ws fast. It provides some utilities to efficiently perform some operations such as masking and unmasking the data payload of WebSocket frames. URL: https://github.com/websockets/bufferutil
bcrypt-ts-edge - Optimized bcrypt written in typescript modified for serverless environments like Vercel Edge. URL: https://www.npmjs.com/package/bcrypt-ts-edge
next-auth - authentication for Next.js with support for multiple providers. URL: https://next-auth.js.org/
@auth/prisma-adapter - URL: https://authjs.dev/getting-started/adapters/prisma?framework=next-js
react-hook-form - This is a library that helps us manage forms in React. It integrates well with ShadCN form components. It takes care of things like managing form state, handling form submissions, validating form inputs and displaying error messages. So we don't have to write all that ourselves. URL: https://react-hook-form.com/ & https://ui.shadcn.com/docs/components/form
@hookform/resolvers - The @hookform/resolvers package provides integrations between react-hook-form and validation libraries like zod. It enables react-hook-form to leverage the validation schemas from these libraries directly, making it simpler to apply custom validation rules. This way we don't have to write custom validation functions. URL: 
jest - JavaScript Testing Framework. URL: https://jestjs.io/
ts-jest -  Jest transformer with source map support that lets you use Jest to test projects written in TypeScript. URL: https://kulshekhar.github.io/ts-jest/
ts-node - TypeScript execution and REPL for node.js. URL: https://typestrong.org/ts-node/
@types/jest - type definitions for jest.
@types/node - type definitions for node.
dotenv - module that loads environment variables from a .env file into process.env. URL: https://github.com/motdotla/dotenv
@paypal/react-paypal-js - abstract away complexities around loading the PayPal JS SDK scripts. URL: https://paypal.github.io/react-paypal-js/
query-string - Parse and stringify URL query strings. URL: https://github.com/sindresorhus/query-string
recharts - a composable charting library built on React components. URL: https://recharts.org/
slugify - slugifies a string. URL: https://github.com/simov/slugify
uploadthing - file uploads for developers. Library provides middleware support, file type validation, custom metadata. URL: https://uploadthing.com/
@uploadthing/react - packages for react and nextjs to use uploadthing. URL: https://docs.uploadthing.com/getting-started/appdir#install-the-packages
embla-carousel-autoplay - a bare bones carousel library with great fluid motion and awesome swipe precision. URL: https://www.embla-carousel.com/
stripe - The Stripe Node library provides convenient access to the Stripe API from applications written in server-side JavaScript. URL: https://github.com/stripe/stripe-node
@stripe/stripe-js - This package allows Stripe.js to be imported as a CommonJS module or ES module. URL: https://stripe.com/docs/js
@stripe/react-stripe-js - React components for Stripe.js and Elements. URL: https://github.com/stripe/react-stripe-js
Resend Node.js SDK - Node.js library for the Resend API. URL: https://github.com/resendlabs/resend-node
react-email - A collection of high-quality, unstyled components for creating beautiful emails using React and TypeScript. It reduces the pain of coding responsive emails with dark mode support. It also takes care of inconsistencies between Gmail, Outlook, and other email clients for you. URL: https://github.com/resend/react-email
@react-email/components - A collection of all components React Email. URL: https://github.com/resend/react-email

#Useful Commands
git add .
git commit -m 'Comment'
git push
npx shadcn@latest add componentname
npm test (run unit tests)
npm run build (test out typescript ok before deploying)
npm run email (test out email templates)
Use this comment line to disable elint on the next line of code:
// eslint-disable-next-line @rule/name
e.g. for the formatErrors util using type Any:
// eslint-disable-next-line @typescript-eslint/no-explicit-any

Code
crypto.randomUUID() to create a UUID
Number.EPSILON is a verify small number that can be added to help with avoiding issues in rounding functions
Get parameters from path, e.g. in app/pathname/[id]/page.tsx use:
- Server component
const SomePageOrComponent = async (props: {params: Promise<{someParam: string;}>;}) => {
  const { someParam } = await props.params;
}
const SomePageOrComponent = async (props: {searchParams: Promise<{someParam: string;}>;}) => {
  const { someSearchParam } = await props.params;
}
- Client component
import { useSearchParams } from 'next/navigation';
const SomePageOrComponent = () => {
  const searchParams = useSearchParams();
  const someSearchParam = searchParams.get('someParam');
}
To get access to .env variables when not in NextJS structure use .env package:
import dotenv from 'dotenv'
dotenv.config()

VSCode Shortcuts
ctrl+b to toggle Explorer
alt+left mouse click to place curse in multiple places to add text in all places simultaneously
alt+double left mouse click to select text to next space in multiple places to overwrite selected text simultaneously
ctrl+. to bring up quick fix context menu on some code or variable with and issue and select fix, e.g. add missing import
shift+alt+↓ to copy a line down

Snippets
sfc to create Statless Function Component snippet
trycatch to create try...catch snippet
.class1.class2 to create a div tag snippet with these css classes, e.g. <div className="class1 class2"></div>
htmtag.class1.class1 to create htmtag snippet with those css classes, e.g. aside.class1 will create <aside className="class1"></aside>

Node Console Commands
npm run dev
npx prisma studio

#TypeScript
satisfies ThisType - ensures object structure is compatible with ThisType

#App Creation & Basic Layout
- Create Next App
npx create-next-app@latest
code appname
npm run dev
- ShadCN Setup
npx shadcn@latest init
npx shadcn@latest add componentname
Note: Shad CN has "toast" component that can be installed and then import Toaster from @/components/ui/toaster to app/layout.tsx and put somewhere in HTML to output messages. On pages needing toast meassages import useToast from @/hooks/use-toast and ToastAction from @/components/ui/toast'.
- Root Group & Layout
- Header & Footer
npx shadcn@latest add button
npm i lucide-react
- Theme Toggle
npm i next-themes
npx shadcn@latest add dropdown-menu
- Loading & Not Found
Test loading page is working by creating arrow function and add delay on page of 2 seconds:
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const Homepage = async () => {
  await delay(2000);
  return <>Prostore</>;
};
export default Homepage;
- Responsive Sheet Menu
npx shadcn@latest add sheet
- List Sample Products
npx shadcn@latest add card

#PostgreSQL & Prisma
- PostgreSQL Setup
Log into Vercel->Storage then on Neon click Create
Choose region, e.g. pdx1, select Free plan then click Continue
Name the database, e.g. prostore-db, then click Create
Click Show secret
- Prisma Setup
Object relational mapper (ORM) that allows us to interact with our DB and map our scheme with models
npm i -D prisma @prisma/client
npx prisma init
Replace DATABASE_URL added to .env with the one from Neon setup in Vercel
- Schema & Models
REF: https://www.prisma.io/docs/orm/prisma-schema/data-model/models
Add script to package.json to generate client for models to run after deployed to server:
"postinstall": "prisma generate"
Generate client after any changes to models while developing (stop server first):
npx prisma generate
Create model in DB and name is a comment on this migration:
npx prisma migrate dev --name init
Use Prisma Studio to manage DB:
npx prisma studio
- Seed database:
Create seed.ts file in db folder, import PrismaCLient & sampleDasta then create function to seed DB and run it:
npx tsx ./db/seed
Check data via Prisma Studio
- Load data from DB
REF: https://nextjs.org/docs/app/building-your-application/data-fetching/server-actions-and-mutations
Add 'actions' folder to lib folder
Add 'modelname.actions.ts' file, add 'use server' directive and import PrismaClient then add async functions to fetch, update and delete data
Add a util to convert prisma objects to regular JS objects
Import action on page.tsx that needs to use it (needs to be async). E.g.
import { getLatestProducts } from '@/lib/actions/product.actions';
const Homepage = async () => {
  const latestProducts = await getLatestProducts();
  return (<><ProductList data={latestProducts} title='Newest Arrival' limit={4} /></>);
};
export default Homepage;
- Zod Type Validation
Zod allows us to create validation schemas so that we don't have to manually validate data. Provides runtime validation whereas TypeScript prvides compile-time validation.
REF: https://zod.dev/
npm i zod
Add 'types' folder to root of project, add 'index.ts' file and export type Modelname
Add 'validators.ts' to lib folder, import z from zode and add schemas using z.object for inserting and updating data
In index.ts from types folder import z from zode and import schemas from validators then use z.infer for the schema to use so only need to add properties to the type that are not in the schema. E.g.
export type Modelname = z.infer<typeof insertModelnameSchema> & {
  id: string;
  createdAt: Date;
};
In component or page import Modelname from types and use for the input property type. E.g.
import { Modelname } from '@/types';
const Componentname = ({ modelname }: { modelname: Modelname }) => { return Some HTML };
- Transactions
REF: https://www.prisma.io/docs/orm/prisma-client/queries/transactions
prisma.$transaction(async (tx) => {const sender = await tx.modelname.update({data: {...}, where: {...},})}

#Serverless Environment Config
REF: https://neon.tech/docs/serverless/serverless-driver
Install these packages:
npm i @neondatabase/serverless @prisma/adapter-neon ws
npm i -D @types/ws bufferutil
To use the adapter update prisma/schema.prisma add this to generator client:
previewFeatures = ["driverAdapters"]
Stope the dev server and regenerate the client after updating schema.prisma:
npx prisma generate
Add 'primsa.ts' file to db folder (see resources)
Update any actions to pages that connect to db to import prisma from @/db/prisma and no need to intiaitate it every function now.
Any action that needs to connect to db just add this:
import { prisma } from '@/db/prisma';

#CD to Vercel
- Before initial deployment build app and make sure it's ok to release:
npm run build
- Add initial commit to GitHub repo:
git init
git add .
git commit -m 'Initial commit'
Create GitHub repo, e.g. prostore, then push to mainline branch in remote repo
git branch -M main
git remote add origin https://github.com/jstoops/prostore.git
git push -u origin main
- Add project to Vercel
Add New...->Project
Import Git Repositiory, e.g. prostore, then click Import
Copy .env file contents and paste in Environment Variables Key text box
Optional step (if latest Next componets not compatible with latest React, e.g. if having to select legacy-peer-deps) select Build and Output Settings->toggle on Install Command and add:
npm install --legacy-peer-deps
Click Deploy
Test using project URL, e.g. https://prostore-three-steel.vercel.app/
Copy URL and in project Settings->Environment Variables update NEXT_PUBLIC_SERVER_URL to that without the trailing slash, e.g. https://prostore-three-steel.vercel.app
Everytime you push to remote repo it will deploy to Vercel

#Authentication with Next Auth
- User-based models
REF: https://authjs.dev/getting-started/adapters/prisma?framework=next-js
Add User, Account, Session and VerificationToken schemas to prisma/schema.prisma
Stop dev server and run:
npx prisma generate
npx prisma migrate dev --name add_user_based_tables
Restart prisma studio and check new tables added to db
- Seed user data
Install byrypt-ts-edge to hash passwords to do this using TypeScript and in serverless enviornment:
npm i bcrypt-ts-edge
Import hashSync from bcrypt-ts-edge to db/sample-data.ts and use by passing in password and salt, e.g.
hashSync('password', 10)
Add deleteMany() for new tables and seed users using createMany() on sample user data in db/seed.ts
Seed db:
npx tsx ./db/seed
Test by refreshing prisma studio page and check for 2 rows in user table
- Next Auth v5 setup for email/password
REF: https://next-auth.js.org/providers/credentials
Install Next Auth (only use @beta is v5 hasn't been released yet and legacy-peer-deps if errors with React 19 dependencies):
npm i next-auth@beta --legacy-peer-deps
Install Prisma Adapter:
npm i @auth/prisma-adapter
Add environment variables NEXTAUTH_URL, NEXTAUTH_SECRET and NEXTAUTH_URL_INTERNAL
REF: https://next-auth.js.org/configuration/options#nextauth_secret
Generate secret by runnign ssl command in OpenSSL command prompt:
openssl rand -base64 32
Copy generated secret and set it as the value for NEXTAUTH_SECRET in .env file and add:
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_URL_INTERNAL=http://localhost:3000
Create config options file in root of project called 'auth.ts' for pages, sessions using JWT strategy with 30 day token expiry, prisma adapter, and array of providers
REF:
https://next-auth.js.org/configuration/options#pages
https://next-auth.js.org/configuration/options#session
https://next-auth.js.org/configuration/providers/credentials
Create catch all API route for /api/auth
REF: https://next-auth.js.org/configuration/initialization#route-handlers-app
Create app/api/auth/[...nextauth]/route.ts file with:
import { handlers } from '@/auth';
export const { GET, POST } = handlers;
Test by going to http://localhost:3000/api/auth/session and null should return instead of Not Found page
- Sign in/out action
- Sign in page/form
Test via Web Dev Tools in Storage->Cookies and looks for authjs.session-token and go to http://localhost:3000/api/auth/session to see what's in the session
- Sign out button
- Zod schema / validation
- Sign up page/form
- Error handling
See formatError in utils
- JWT callback
REF: https://next-auth.js.org/configuration/callbacks#jwt-callback
We get JWT sent to client when we log in then that token is sent to the server with every request to establish & keep authentication & know which user we are. By default this token has some data in it like user ID.
To customize the data in the token like add user role to the token then you have to create a callback called jwt, which is called whenever a JWT is created, i.e. at sign in, or updated, i.e. whenever the session is accessed in the client.
To make something added to the token available thyen must explicitly forward it to the client in the session callback.
- Authentication Flow:
1. Users log in with email and password.
2. The credentials are checked against the database using Prisma.
3. If the credentials are correct, a JWT (JSON Web Token) is created for the user.
4. The JWT contains the user's info (like ID and role) and is encrypted and stored in the session cookie.
5. The JWT is sent with every request to authenticate the user.
6. The JWT is used to create a session that holds the user’s details (ID, name, email).
7. The session allows the application to identify the logged-in user without needing to query the database again.
8. The JWT and session data expire after a set time (e.g., 30 days).

#Session Cart ID Cookies
REF: https://authjs.dev/reference/nextjs#authorized
Create UUID for session cart ID when user comes to the site to use in action to connect the user to their cart whether they're logged in or not.
Where we'll do this is in a callback added to the auth.ts file called authorised that is invoked when a user needs authorization, using Middleware.
We need to setup our Middleware to use our auth file to run authorized on every request unless we specify certain routes that we don't won't that Middleware to be used on.
Middleware is a function that we can run between the request and response so it will run on every page.
In this function we'll create the session ID and return it using NextResponse so the cookie is in the headers.

#Protecting paths/routes
REF: https://authjs.dev/getting-started/session-management/protecting?framework=next-js
After creating middleware.ts file we can use the authorized callback in auth.ts to check if authorized and what the current route is.
Create an array of regex patterns of paths we want to protect in the authorized callback

#PayPal Payments
- PayPal Sandbox Setup
https://developer.paypal.com/
Enable Sandbox mode
Testing Tools->Sandbox Accounts
Create personal account to pay for stuff and business account to accept payments
Apps & Credentials->Create App
Copy app Client ID & Secret key to .env file & add API URL (sandbox for testing):
PAYPAL_API_URL="https://api-m.sandbox.paypal.com"
PAYPAL_CLIENT_ID=
PAYPAL_APP_SECRET=
Create lib/paypal.ts file with base API URL
- Generate Access Token
REF: https://developer.paypal.com/reference/get-an-access-token/
Add paypal object and generateAccessToken function to lib/paypal.ts
- Create Order
Create Order PayPal docs: https://developer.paypal.com/docs/api/orders/v2/#orders_create
Add createOrder function to paypal object in lib/paypal.ts
- Capture Payment
Capture Payment PayPal docs: https://developer.paypal.com/docs/api/orders/v2/#orders_capture
Add capturePayment function to paypal object in lib/paypal.ts
- Jest Testing
generate token from paypal
creates a paypal order
simulate capturing a payment from an order
- PayPal action
createPayPalOrder
approvePayPalOrder
updateOrderToPaid
- PayPal Buttons
Install React PayPal:
npm i @paypal/react-paypal-js

#Stripe Payments
Dummy CC: 4242 4242 4242 4242, 12/34, 123
- Stripe Account Setup
https://stripe.com/
Make sure in default sandbox or enable test mode
REF: https://docs.stripe.com/api
Copy publishable key and secret keys to .env to these variables:
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
STRIPE_SECRET_KEY
Add keys to vercel
Install packages:
npm i stripe @stripe/stripe-js @stripe/react-stripe-js
Note: To be PCI compliant, you must load Stripe.js directly from https://js.stripe.com. You cannot include it in a bundle or host it yourself. This package wraps the global Stripe function provided by the Stripe.js script as an ES module.
- Payment Intent
Represents a specific transaction for collecting payment from a customer. It's an attempt to collect money containing the info for a payment, track it's status and handle any authentication.
Overall steps:
1. Create a payment intent
2. Confirm payment on client
3. Check payment status
4. Handle success/failure
Intent status updates:
a) Requires Payment Method
b) Requires Confirmation
c) Requires Action
d) Processing
e) Succeeded
f) Canceled or Failed
Note: amount for payment intent is in lowest currency denomimator, e.g. cents
- Stripe Form Component
REF: https://www.npmjs.com/package/@stripe/react-stripe-js - see Using hooks
- Payment Success Page
- Webhook for Payment
A webhook is a way for a service to notify another service whern something happens.
We need to notify our app when a payment is made through Stripe and mark isPaid with the datetime paid. This is for production only becuase the webhook needs to be able to hit an endpoint of the website and localhost isn't accessible to the public Internet.
REF: https://docs.stripe.com/webhooks#webhook-endpoint-def
1. Create new route for Stripe webhook in app/api/webhooks/stripe/route.ts
2. Export updateOrderToPaid order action
3. Import { NextRequest, NextResponse } from 'next/server'; Stripe from 'stripe'; { updateOrderToPaid } from '@/lib/actions/order.actions';
4. Create async function POST that takes in a request and if the Stripe event is charge.succeeded update order to isPaid
5. Register endpoint in Stripe Dashboard by going to Developers->Webhooks in bottom left then click Add destination
6. Select event: charge.succeeded then click Continue ->
7. Select Webhook endpoint and click COntiunue ->
8. Enter live site endpoint URL, e.g. https://prostore-three-steel.vercel.app/api/webhooks/stripe, with optional description
9. Click Reveal next to Signign secret and copy it
10. Add STRIPE_WEBHOOK_SECRET environment variable in Vercel/live site set to copied value
11. Deploy latest cope wioth webhook endpoint to live site
Test: submit order on live site, pay with stripe and check webhook dashboard for the charge.succeeded event then check DB for paymentResult with id & status, isPaid set to true and paidAt to event datetime

#Jest Setup & Testing
Install Jest for typescript & types:
npm i -D jest ts-jest ts-node @types/jest @types/node dotenv --legacy-peer-deps
Initialize Jest:
npm jest@latest
- Would you like to run Jest as your 'test' script in package.json? ... Yes
- Would you like to use Typescript for the configuration file? ... Yes
- Choose the test environment that will be used for testing ... node
- Do you want to add coverage reports? ... No
- Which provider should be used to instrument code for coverage? ... v8
- Automatically clear mock calls and instances between every test? ... Yes
In jest.config.ts file find preset, uncomment it and set to:
preset: 'ts-jest',
Add command to package.json scripts to constantly watch the tests:
"test:watch": "jest --watch"
Create dotenv setup file called 'jest.setup.ts' for jest in root of project with:
require('dotenv').config();
Tell Jest where config file is in jest.config.ts by searching for setupFiles, uncomment and add path to file in array:
setupFiles: ['<rootDir>/jest.setup.ts'],
Can create tests in same folders as code being tested or create 'test' folder in root of project for all tests with files matchign name of file being tested with .test added, e.g. paypal.test.ts
Create tests in the format:
test('adds 1 + 2 to equal 3', () => {
  expect(sum(1, 2)).toBe(3);
});
Run tests:
npm test
Spy: a function that monitors and records calls made to another function and can control the return values
Mock: can use a spy to simulate an response to use as a mock for testing another function that expects a certain response.

#File Uploads with uploadthing
REF: https://docs.uploadthing.com/getting-started/appdir
- Go to https://uploadthing.com/ and signin with GitHub
- Create a new app, enter app name e.g. prostore, select free tier (up to 2GB file storage), click Create app
- Select API Keys, copy token and past in .env file
- Create UPLOADTHING_SECRET key in .env then copy and paste Secret Key to that
- Create UPLOADTHING_APPID key in .env then copy and paste from URL (between personal-team/ and /api-keys)
- Setup file router in app/api/uploadthing/core.ts
REF: https://docs.uploadthing.com/getting-started/appdir#set-up-a-file-router
  - Copy example without const auth using fakeid and import { auth } from '@/auth'
  - Remove the comments & maxFilesCount
  - Remove req from middleware input properties and replace function code with:
const session = await auth();
if(!session) throw new UploadThingError("Unauthorized");
return { userId: session?.user?.id };
  - Remove file from pnUploadComplete input properties and remove all function code except the return
- Add 'router.ts' file to app/api/uploadthing folder and copy code from https://docs.uploadthing.com/getting-started/appdir#create-a-next-js-api-route-using-the-file-router, remove comments
- Add UploadButton and UploadDropzone components in lib/uploadthing.ts from https://docs.uploadthing.com/getting-started/appdir#create-the-upload-thing-components
- Create configs for the domains
In order to to use uploadthing, whichs a remote server, we need to add the URL to the images object in the config
In next.config.ts add to nextConfig:
images: {remotePatterns: [{protocol: 'https', hostname: 'utfs.io', port: '',},], },
- Install uploadthing for react:
npm i uploadthing @uploadthing/react

#Dynamic Metadata
REF: https://nextjs.org/docs/app/api-reference/functions/generate-metadata
Take in params and use in page title instead of setting to a string. Great for search result pages.

#Emails Using Resend
1. Go to resend.com and login/create an account (usng Google or GitHub)
2. Select API Keys & click Create API Key, e.g. prostore, Full access, All domains
3. Add RESEND_API_KEY and SENDER_EMAIL to .env file and SENDER_EMAIL to lib/constants/index.ts
4. Install Resend, React Email and components for email templates:
npm i resend react-email @react-email/components
5. Create 'email' folder in the root of the project
6. Create index.tsx to initialize resend object & send an email in sendPurchaseReceipt function
7. Import { Resend } from 'resend'; { SENDER_EMAIL, APP_NAME } from '@/lib/constants'; import { Order } from '@/types';
8. Create purchase-receipt.tsx component file for email template
9. Update order action updateOrderToPaid to call sendPurchaseReceipt as the last step

Testing:
- Register account using the same email that you registered with resend, e.g. your Gmail account
- Submit an order ans pay for it
- Check Resend dashboard->Emails to see email was sent
- Check email address it was sent to received email

Preview email template:
- Mock order data used in template
- Create npm script in package.json:
"email": "cp .env ./node_modules/react-email && email dev --dir email --port 3001"
- Run the server:
npm run email
- Go to http://localhost:3001 and select email template to review from the left
- Ctrl+C t stop the server

#Protect Routes
- Add 'auth-guard.ts' to lib folder
- Import { auth } from '@/auth'; { redirect } from 'next/navigation';
- Create requireAdmin function that redirects the user to the /unauthorized page if not an admin
- Create app/unauthorized folder and page.tsx
- In all page.tsx files within the app/admin folder import { requireAdmin } from '@/lib/auth-guard'; and at the top of the page function call it (may need to make the function async):
await requireAdmin();

#Troubleshooting

Problem:
Starting node dev server has issues and restarting doesn't work
Solution:
Clear the chache by deleting the .next folder in the the root of the project
Problem:
When deploying to Vercel or using npm run build you see this error:
Error: 'query' is defined but never used. @typescript-eslint/no-unused-vars
Solution:
Option 1: ignore it if understand it is just a variable you haven't used yet and plan to in a later build

Following options are NOT recommended for production but ok for testing if it really bothers you:
Option 2: in next.config.ts add to NextConfig:
typescript: {
// Will still allow production build with type errors!
  ignoreBuildErrors: true,
},
Option 3: disable type rules completely in .eslintrc.json file:
{
...
  "rules": { "@typescript-eslint/no-unused-vars": "off" }
}
or just for certain files:
{
...
  "overrides": [ {
    "files": ["path/to/your/file.ts", "path/to/another/file.tsx"],
    "rules": { "@typescript-eslint/no-unused-vars": "off" }
  } ]
}



Problem:
Error: NextRouter was not mounted. https://nextjs.org/docs/messages/next-router-not-mounted
Solution:
Change import statement to use navigation instead of router:
import { useRouter } from 'next/navigation';

Problem
npm run build
uncaughtException [Error: EPERM: operation not permitted, open
Solution:
Run VSCode as admin, restart computer or update permissions of files to not be read-only

Problem
npm run email
'cp' is not recognized as an internal or external command, operable program or batch file.
Solution:
Change this script in the package.json file:
cp .env ./node_modules/react-email && email dev --dir email --port 3001
To:
@powershell copy .env ./node_modules/react-email; email dev --dir email --port 3001