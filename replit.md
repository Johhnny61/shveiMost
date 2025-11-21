# ШвейМост (ShveiMost) - B2B Платформа для Швейных Заказов

## Overview
**ШвейМост** is a B2B platform connecting sellers (especially Wildberries suppliers) with verified sewing factories in Kyrgyzstan. It manages the entire order lifecycle, from creation to fulfillment, incorporating an integrated chat system, verification process, and payment handling. The platform aims to streamline operations for businesses in the garment industry, offering efficient order management and reliable factory partnerships.

## User Preferences
I prefer simple language.
I want iterative development.
Ask before making major changes.
Do not make changes to the folder `Z`.
Do not make changes to the file `Y`.

## System Architecture

### UI/UX Decisions
The platform features an adaptive design for all devices, utilizing a Telegram-style chat for familiar user experience. It includes loading indicators for asynchronous operations, informative error messages, and modal windows for critical actions. The styling is implemented using Tailwind CSS.

### Technical Implementations
The frontend is built with React 18 and React Router. Firebase (Authentication, Firestore, Storage) serves as the backend. The system supports four user roles: Administrator, Customer, Manufacturer, and Tester. Key features include:

-   **Order Management**: Detailed order creation with image uploads (up to 5 per order), categorization, deadline and budget setting, status tracking, and manufacturer response system with ResponseModal for submitting proposals (price, deadline, comments).
-   **Chat System**: Real-time messaging with text, image, and file support, read indicators, and new message notifications, integrated as a "Messages" tab within user dashboards.
-   **Manufacturer Verification**: Manufacturers upload identification documents, production photos (min. 3), and a work portfolio (up to 15 images) for administrator moderation, resulting in verification badges. Admin panel features expandable ImageGallerySection components for reviewing verification photos.
-   **Subscription & Payments**: Monthly and quarterly subscription plans are supported through a manual payment process involving QR code generation for M-Bank and universal links for Bakai Bank. Users upload payment receipts for administrator approval.
-   **Admin Panel**: Provides comprehensive control over user management, verification moderation (with expandable photo galleries), subscription management, order viewing, and platform statistics.
-   **Dialog System**: Custom ConfirmDialog component with DialogContext for consistent in-app modals (confirm, alert, success, error) replacing browser dialogs.

### System Design Choices
The project directory is structured for modularity, separating components, contexts, services, and utilities. Firebase collections are used for `users`, `orders`, `messages`, `verifications`, and `subscriptions`. Security is managed via Firebase Authentication and Firestore Security Rules. Client-side form validation is implemented, and all asynchronous operations include loading indicators. 

**Firestore Query Optimization**: Queries are simplified to avoid composite index requirements - complex queries using multiple where() + orderBy() clauses have been replaced with simple queries, with sorting and filtering handled client-side (e.g., ChatNotifications.js).

**Recent Changes (Nov 20, 2025)**:
- Added ResponseModal for manufacturer order responses
- Implemented ImageGallerySection for expandable verification photo galleries
- Created DialogContext + ConfirmDialog for custom in-app modals
- Fixed Firestore composite index errors in ChatNotifications.js
- Fixed ResponseModal to use currentUser.displayName/email fallbacks
- Fixed DialogContext stale state closures with functional updates
- Added EditOrderModal for customers to edit open orders (title, description, quantity, budget, deadline, images)
- Created ResponsesModal for customers to view, accept, or reject manufacturer responses to their orders
- Added admin Messages tab - admins can now message any user directly
- Implemented service-layer functions (acceptResponse, rejectResponse) in orderService for better code organization
- Enhanced mobile responsiveness across Dashboard header and order cards
- Added logout confirmation dialog using DialogContext
- Added loading animation to login button
- Connected Manufacturers tab buttons - loads real verified manufacturers, allows direct messaging
- **Mobile UI Redesign**: Compact single-line statistics with horizontal scrolling, bottom navigation bar with 3 tabs (Мои заказы, Поставщики, Профиль) replacing sidebar on mobile
- **Profile Section Restructure**: Moved Verification and Subscription into Profile section for all user roles and screen sizes, with sub-navigation (Информация, Верификация, Подписка)
- **Response Editing**: Manufacturers can now edit their submitted responses instead of creating duplicates; edit form pre-fills with existing data, preserves all metadata (submittedAt, manufacturerId, etc.), supports both decimal and integer pricing, maintains backward compatibility with legacy "comments" field alongside new "message" field
- **Customer Dashboard Improvements**: 
  - Restored Manufacturers (Поставщики) tab in left sidebar and mobile navbar
  - Implemented compact order list with detail view on click (OrderDetail component)
  - Replaced refresh button with "+" button for creating new orders
  - Added detailed order view with all information, images, and action buttons
- **Customer Profile Enhancement**: Added business information fields - monthly revenue (₸), selling categories (multi-select from 9 options), marketplace/website link
- **Firestore Security Rules Fix**: Fixed permission-denied error in chat - admins and testers can now send messages
- **Messenger Page (Nov 20, 2025)**:
  - Created standalone MessengerPage component with Telegram-style two-panel interface (conversation list + chat view)
  - Added /messenger route for unified messaging experience across all user roles
  - Updated Dashboard notification icon to redirect to /messenger instead of dropdown (now visible for ALL user roles including admin)
  - Implemented chatService.js logic to skip order document updates for direct chats (orderId starting with "direct_")
  - Enhanced Firestore security rules for direct_admin_* chats - now restricted to admin and specific participant only (not all authenticated users)
  - Fixed all Firestore Timestamp rendering errors across AdminDashboard, ManufacturerDashboard, CustomerDashboard, ResponsesModal - converted timestamp objects to localized strings using toDate().toLocaleDateString/toLocaleString
  - Updated Firestore security rules to allow participants to mark messages as read (isRead/read fields) - fixes notification not disappearing issue
  - Fixed chat list loading logic - now loads all chats with messages for each user role correctly
  - Fixed lastMessage display - now shows actual message text instead of "Нет сообщений" (supports both 'message' and 'text' fields)
  - Architecture: Direct chats use format "direct_admin_${userId}" as orderId, bypassing order document requirements
  - **Admin "New Chat" Feature**: Added "➕ Новый чат" button for admin in MessengerPage header, opens modal with all users list, allows initiating direct chat with any user
  - **IMPORTANT**: Firestore rules must be manually deployed via Firebase Console for read receipts to work
  - **OrderDetailsPanel (Nov 20, 2025)**: Desktop-only right panel in MessengerPage showing order photos, budget, deadline, description, quantity, category for manufacturers viewing order-based chats (not direct chats)
  - **Admin Direct Chat Improvements (Nov 20, 2025)**: 
    - Admin messages now display in blue, user messages in gray for clear visual distinction
    - Admin no longer marks messages as read in direct chats to avoid misleading read receipts for users
  - **Manufacturer List Fix (Nov 20, 2025)**: Removed composite Firestore index requirement in userService by using simple query + client-side sorting; renamed all "Поставщики" labels to "Производители" throughout CustomerDashboard
  - **Production Status System (Complete - Nov 20, 2025)**: 
    - Added PRODUCTION_STATUSES constants in orderService (10 stages: awaiting payment → materials purchase → pattern development → cutting prep → sewing → quality control → packaging → shipped → awaiting confirmation → customer confirmed)
    - Created updateProductionStatus() and confirmOrderCompletion() functions for manufacturer workflow tracking
    - Manufacturer UI: ProductionStatusManager component in MyOrders - dropdown to select and update production status, auto-converts SHIPPED to AWAITING_CONFIRMATION, shows read-only green card when awaiting customer confirmation
    - Customer UI: OrderDetail displays production status in blue card, "Confirm receipt" button appears when status is AWAITING_CONFIRMATION, confirmation dialog before finalizing
    - Status preservation: Final status saved as 'customer_confirmed' for historical record after customer confirms order
    - Security: Validates manufacturer is assigned to order before allowing status updates, validates customer owns order before allowing confirmation
    - Known limitation: No strict validation of status progression sequence (can be added as future enhancement)
  - **OrderPage Component (Nov 20, 2025)**:
    - Created standalone /order/:orderId route with OrderPage component for detailed order viewing
    - Universal page accessible to all authenticated users (customers, manufacturers, admins)
    - Displays complete order information, images, status, production tracking
    - Role-based actions: customers can edit/view responses, manufacturers can respond/update status
    - Added getOrderById() function to orderService for fetching individual orders
  - **Manufacturer Dashboard Improvements (Nov 20, 2025)**:
    - Converted OrdersFeed and MyOrders lists to compact single-line format matching customer dashboard
    - Click on any order navigates to /order/:orderId route for detailed view
    - Shows production status inline for manufacturer's active orders
    - Indicates existing responses with "✏️ Вы откликнулись" badge in available orders feed
  - **Manufacturer Profile Viewing (Nov 20-21, 2025)**:
    - Created ManufacturerProfileModal component for customers to view full manufacturer details
    - Added getUserById() function to userService for fetching user data
    - OrderPage: "Просмотреть профиль" button appears next to manufacturer name (customer view only)
    - OrderDetail: "Профиль производителя" button replaces "Просмотреть отклики" after manufacturer selection
    - ManufacturersList: Removed email/phone display for privacy, added "💬 Написать" button for direct messaging
    - ManufacturersList: Click on manufacturer card opens full profile modal with all details
    - Modal displays: company info, contact details, verification badge, production photos, portfolio gallery
    - Full-screen image viewer for production/portfolio photos with click-to-expand functionality
    - Direct messaging integration: "Написать" button navigates to /messenger with direct chat context
  - **Currency Standardization (Nov 21, 2025)**:
    - Replaced ₸ symbol with "сом" across entire application (OrderPage, CustomerDashboard stats, ManufacturerDashboard, MessengerPage)
    - All budget, price, and revenue displays now consistently show "сом" suffix
  - **Firestore Security Rules Update (Nov 21, 2025)**:
    - Updated users collection read permissions to allow customers to view manufacturer profiles
    - Customers can now read manufacturer data for selection and profile viewing
    - Manufacturers can read customer data for order communication
    - **CRITICAL**: Rules must be manually deployed via Firebase Console: `firebase deploy --only firestore:rules`
  - **Manufacturer Profile System Improvements (Nov 21, 2025)**:
    - ManufacturerProfileModal now loads verification data from BOTH `verifications` and `verification_requests` collections
    - Implemented intelligent data merging: request-era data has priority for scalar fields (bank_details, address, description), while all photo arrays are unioned
    - Deep merge of `documents` object: preserves legacy fields (innUrl, certificateUrl) while allowing request-era updates
    - Photo arrays unified: productionPhotos + documents.photoUrls merged and deduped, same for portfolioPhotos + documents.portfolioUrls
    - Gallery display combines all sources (3 total: legacy productionPhotos, request productionPhotos, documents.photoUrls) with deduplication
    - Manufacturer list cards enhanced: shows address, experience, employees, description; removed email/phone for privacy
    - Document availability badges: "📄 ИНН и документы" and "💳 Банковские реквизиты" displayed for verified manufacturers
    - Profile button removed from OrderDetail manufacturer name display (kept only in actions footer)
    - Complete backward compatibility: works with legacy-only, request-only, or mixed verification data
    - **KNOWN ISSUE**: permission-denied error in browser console until Firestore rules are manually deployed (see line 112)

## External Dependencies
-   **Firebase**: Authentication, Firestore, Storage
-   **M-Bank**: Payment integration via QR codes
-   **Bakai Bank**: Payment integration via universal links