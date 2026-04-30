# Intelligent Health Monitoring and Risk Prediction System - Implementation Plan

This plan outlines the architecture, folder structure, and technical approach for building the MVP of the Intelligent Health Monitoring and Risk Prediction System. The design strictly adheres to the requirements defined in the BRD, PRD, and SRS, as well as the overarching project rules.

## User Review Required

> [!IMPORTANT]
> Please review the proposed folder structure and architecture to ensure it aligns with your expectations before we proceed to execution.

> [!WARNING]
> We will need a MongoDB Atlas connection string for the backend implementation. Please ensure you have this ready when we begin development, but do not share it in plain text if it contains sensitive credentials.

## Open Questions

> [!NOTE]
> 1. Do you have a preferred UI framework/library for the React frontend (e.g., Tailwind CSS, Material UI, Chakra UI), or should we use standard CSS/SCSS with custom components?
> 2. For the ML Service, do you have a pre-trained model ready, or should we implement a mock/stub ML inference endpoint for the MVP phase until a real model is available?

## System Architecture

The system will employ a strict 3-tier architecture:

1. **Frontend (Presentation Layer)**
   - **Tech Stack**: React, Vite, standard JavaScript (or TypeScript if preferred), React Router, Axios.
   - **Key Rules**: All components must be functional components using hooks. The UI must strictly use color-coding for risk levels (Green=Low, Yellow=Medium, Red=High).

2. **Backend (Application Logic & API Gateway)**
   - **Tech Stack**: Node.js, Express.js, Mongoose.
   - **Responsibilities**: User authentication (JWT), data validation (crucial for health inputs), database CRUD operations, and routing prediction requests to the ML service.
   - **Key Rules**: Every API endpoint must have a corresponding unit test (e.g., using Jest + Supertest). Range validation must be enforced before saving health data to MongoDB.

3. **ML Service (Data Processing & Prediction)**
   - **Tech Stack**: Python, FastAPI.
   - **Responsibilities**: Receive health data, process it, and return a risk score (Low, Medium, High).
   - **Key Rules**: Code must strictly adhere to PEP 8 standards.

4. **Database (Data Persistence)**
   - **Tech Stack**: MongoDB Atlas (NoSQL).
   - **Collections**: Users, HealthRecords, Predictions, Alerts.

## Proposed Folder Structure

```text
/Medical
├── frontend/                  # React Frontend
│   ├── src/
│   │   ├── components/        # Reusable UI components (buttons, inputs)
│   │   ├── pages/             # Page components (Dashboard, Login, HealthInput)
│   │   ├── context/           # React context for state management (Auth)
│   │   ├── hooks/             # Custom React hooks
│   │   ├── services/          # API call wrappers (Axios)
│   │   ├── utils/             # Helper functions (color coding logic)
│   │   ├── App.jsx            # Main app component & routing
│   │   └── index.css          # Global styles
│   ├── package.json
│   └── vite.config.js
│
├── backend/                   # Node.js Express Backend
│   ├── src/
│   │   ├── controllers/       # Route logic (auth, healthData, alerts)
│   │   ├── models/            # Mongoose schemas (User, HealthRecord)
│   │   ├── routes/            # Express route definitions
│   │   ├── middleware/        # JWT auth, data validation logic
│   │   ├── services/          # Axios calls to the ML service
│   │   └── server.js          # Express app setup and entry point
│   ├── tests/                 # Unit tests for API endpoints (Jest)
│   └── package.json
│
└── ml_service/                # Python FastAPI Service
    ├── app/
    │   ├── main.py            # FastAPI application setup
    │   ├── api/               # API endpoints (/predict)
    │   ├── models/            # Pydantic data models for input/output validation
    │   ├── services/          # Prediction logic (ML model inference)
    │   └── core/              # Config and shared utilities
    ├── requirements.txt       # Python dependencies
    └── tests/                 # Unit tests for Python endpoints
```

## MVP Feature Implementation Strategy

1. **Phase 1: Project Setup & Scaffolding**
   - Initialize the Git repository.
   - Set up the 3 main directories (`frontend`, `backend`, `ml_service`).
   - Install base dependencies and configure linters/formatters (ESLint, Prettier, Flake8).

2. **Phase 2: Database & Backend Core**
   - Configure MongoDB Mongoose schemas with strict range validations for health metrics.
   - Implement the Auth system (Login/Signup + JWT).
   - Build REST endpoints for submitting and fetching health data.
   - Write unit tests for all created endpoints.

3. **Phase 3: ML Service API**
   - Setup FastAPI application.
   - Implement the `/predict` endpoint (mock logic initially if model is unavailable).
   - Integrate backend Node.js server to forward health data to the ML service.

4. **Phase 4: Frontend Development**
   - Build routing and authentication flow (Login/Signup pages).
   - Create the Health Data Input form (manual entry with frontend validations).
   - Build the User Dashboard displaying data trends and the color-coded Risk Score.

5. **Phase 5: Alerts & SOS**
   - Implement backend logic to trigger alerts based on ML output.
   - Add SOS button to the frontend UI.
   - Create caregiver view/access role.

## Verification Plan

### Automated Tests
- **Backend**: Run `npm test` using Jest to verify all authentication and CRUD API endpoints.
- **ML Service**: Run `pytest` to ensure the FastAPI `/predict` endpoint correctly handles and processes payloads.
- **Linting**: Run `eslint` for JS and `flake8` for Python to ensure PEP 8 and hooks compliance.

### Manual Verification
- Test end-to-end flow: Create user -> Input health data -> Verify DB storage -> Verify prediction result -> Verify UI Risk Score color-coding (Green/Yellow/Red).
- Test SOS button trigger and ensure alert object is created in the database.
