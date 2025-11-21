# ШвейМост (ShveiMost) - B2B Платформа для Швейных Заказов

## Overview
ШвейМост is a B2B platform designed to connect garment sellers, particularly Wildberries suppliers, with verified sewing factories in Kyrgyzstan. The platform's core purpose is to streamline the entire order lifecycle, from initial creation and negotiation to fulfillment and payment. It features an integrated chat system, a robust factory verification process, and managed payment handling, aiming to enhance efficiency and reliability within the garment manufacturing industry.

## User Preferences
I prefer simple language.
I want iterative development.
Ask before making major changes.
Do not make changes to the folder `Z`.
Do not make changes to the file `Y`.

## System Architecture

### UI/UX Decisions
The platform features an adaptive design, a Telegram-style chat interface for user familiarity, and utilizes Tailwind CSS for styling. It incorporates loading indicators, informative error messages, and modal windows for critical user interactions.

### Technical Implementations
The frontend is developed with React 18 and React Router. Firebase (Authentication, Firestore, Storage) serves as the backend. The system supports Administrator, Customer, Manufacturer, and Tester roles.

**Performance & Security Optimizations:**
- Firestore rules optimized to prevent INTERNAL ASSERTION FAILED errors by minimizing get() calls
- Client-side query filtering for verifications: owner sees all data, others see only approved items
- Conditional queries in useManufacturerProfile hook based on viewer vs. owner context
- Storage rules enforce file size limits and type validation for uploads

Key features include:
-   **Order Management**: Comprehensive order creation with image uploads, categorization, deadline/budget setting, status tracking, and a manufacturer response system for submitting proposals. Customers can edit open orders and manage manufacturer responses.
-   **Chat System**: Real-time messaging with text, image, and file support, read indicators, and notifications. A standalone MessengerPage provides a unified messaging experience, including direct chats between users and administrators.
-   **Manufacturer Verification**: Manufacturers submit identification documents, production photos, and a work portfolio for administrator review and verification badge issuance. The Admin Panel facilitates detailed moderation with expandable image galleries.
-   **Subscription & Payments**: Supports monthly and quarterly subscription plans with manual payment processing via QR codes (M-Bank) or universal links (Bakai Bank). Users upload receipts for admin approval.
-   **Admin Panel**: Centralized control for user management, verification moderation, subscription oversight, order viewing, and platform statistics. Admins can initiate direct chats with any user.
-   **Dialog System**: Custom `ConfirmDialog` component with `DialogContext` for consistent in-app modals (confirm, alert, success, error).
-   **Production Status System**: Manufacturers can update order production statuses through 10 predefined stages. Customers can track status and confirm order completion.
-   **Manufacturer Profile System**: Detailed manufacturer profiles display company info, contact details, verification status, production photos, and portfolio galleries. Customers can view these profiles and initiate direct messages.
-   **Currency Standardization**: All monetary values consistently use "сом" as the currency suffix.

### System Design Choices
The project adheres to a modular directory structure. Firebase collections are used for `users`, `orders`, `messages`, `verifications`, and `subscriptions`. Security is managed via Firebase Authentication and Firestore Security Rules. Client-side form validation and loading indicators for asynchronous operations are standard. Firestore queries are optimized by handling complex sorting and filtering client-side to avoid composite index requirements.

## External Dependencies
-   **Firebase**: Authentication, Firestore, Storage
-   **M-Bank**: Payment integration via QR codes
-   **Bakai Bank**: Payment integration via universal links