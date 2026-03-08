# HAQ - Construction Escrow Platform for India

HAQ is a platform designed to secure payments for construction projects. It holds project funds in escrow, ensuring builders get trusted contractors and contractors get guaranteed payments.

## Project Structure

- `frontend/`: Next.js application (React, Tailwind CSS, GSAP).
- `backend/`: Node.js/Express server (Clerk for auth, Supabase for DB, Razorpay for payments).
- `supabase_schema.sql`: Database schema for Supabase setup.

## Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/Harsh-Codes-77/HAQ.git
cd HAQ
```

### 2. Set Up Environment Variables

#### Frontend
1. Navigate to `frontend/`.
2. Copy `.env.example` to `.env.local`.
3. Fill in your Clerk and Razorpay keys.

#### Backend
1. Navigate to `backend/`.
2. Copy `.env.example` to `.env`.
3. Fill in your Clerk, Supabase, Razorpay, and Cloudinary keys.

### 3. Install Dependencies

```bash
# Frontend
cd frontend
npm install

# Backend
cd ../backend
npm install
```

### 4. Run the Project

#### Start the Backend
```bash
cd backend
npm run dev
```

#### Start the Frontend
```bash
cd frontend
npm run dev
```

The application will be available at `http://localhost:3000`.

## Features

- **Escrow Payments**: Securely hold and release funds based on project milestones.
- **Role-based Dashboards**: Specialized views for Builders and Contractors.
- **Animated UI**: Smooth transitions and modern design using GSAP.
- **Clerk Auth**: Secure authentication and user management.
