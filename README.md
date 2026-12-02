# VisionAttend AI — AI-Based Visual Attendance Management System

A full-stack **MERN + AI (face-api.js)** web application that recognizes registered students through a live browser webcam feed and automatically marks their daily attendance as **PRESENT** with server-side biometric validation and duplicate prevention.

---

## Features

- **Admin Authentication:** Secure JWT-based login, bcrypt password hashing, protected dashboard routes, and password management.
- **Student Management:** Add, edit, delete, search, and filter students with profile photographs and department/semester metadata.
- **AI Face Registration:** Capture a student's face via live webcam or uploaded photograph, extract a 128-dimensional facial descriptor with `face-api.js`, and store it in MongoDB.
- **Live AI Attendance Scanner:**
  - Real-time browser webcam feed (`navigator.mediaDevices.getUserMedia()`) with live bounding-box canvas overlay.
  - Strictly requires **exactly one** clearly detected face (pauses and warns if multiple faces are detected).
  - Detects and flags **Unknown Person** faces without marking attendance.
  - Sends the live descriptor to the backend, where Euclidean distance is verified against MongoDB's stored descriptor and configurable recognition threshold.
  - Prevents duplicate attendance on the same day via backend verification and a MongoDB unique compound index (`{ studentId, date }`).
- **Dashboard & Analytics:** Total students, present today, absent today, overall attendance percentage, 7-day Recharts bar chart, and recent check-in activity.
- **Attendance Records & CSV Export:** Filter by date, status (`PRESENT` / `ABSENT`), or student name/roll number, and download CSV attendance reports.
- **Student Attendance History:** Per-student profile showing total classes, present days, absent days, attendance percentage, and complete chronological log.

---

## Tech Stack

- **Frontend:** React.js (Vite), Tailwind CSS, Shadcn UI (Radix UI + Lucide Icons), Axios, React Router, Recharts, `face-api.js`, Sonner
- **Backend:** Node.js, Express.js, MongoDB Atlas, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, Multer

---

## Project Structure

```text
├── client/
│   ├── public/models/           # Pretrained face-api.js neural network weights
│   ├── scripts/                 # Model downloader script
│   ├── src/
│   │   ├── components/          # Shadcn UI components, layout, stat cards
│   │   ├── context/             # AuthContext
│   │   ├── pages/               # 9 application pages
│   │   └── services/            # Axios API client & face-api.js helpers
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/              # Environment & MongoDB connection
│   │   ├── controllers/         # Auth, Student, Face, Attendance, Settings
│   │   ├── middleware/          # JWT protect, Multer upload, error handlers
│   │   ├── models/              # Admin, Student, Attendance, Setting
│   │   ├── routes/              # REST API routes
│   │   ├── services/            # Face distance & attendance CSV/stats logic
│   │   ├── utils/               # Admin seed utility
│   │   ├── app.js               # Express app
│   │   └── server.js            # Server entry point
│   ├── tests/                   # Node test suite
│   ├── .env.example
│   └── package.json
└── README.md
```

---

## Setup & Installation

### 1. Configure Environment Variables

**Backend (`server/.env`):**
Copy `server/.env.example` to `server/.env` and fill in your MongoDB Atlas URI and secrets:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/ai_attendance?retryWrites=true&w=majority
JWT_SECRET=your_strong_random_jwt_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173

ADMIN_NAME=Admin User
ADMIN_EMAIL=admin@college.edu
ADMIN_PASSWORD=YourStrongPassword123

FACE_MATCH_THRESHOLD=0.5
```

**Frontend (`client/.env`):**
Copy `client/.env.example` to `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
VITE_FACE_MODEL_URL=/models
VITE_DEFAULT_FACE_THRESHOLD=0.5
```

### 2. Install Dependencies

```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 3. Verify Pretrained Face Models

The `face-api.js` model weights are stored in `client/public/models/`. If they are ever missing, re-download them with:

```bash
node client/scripts/download-models.mjs
```

### 4. Seed Default Admin (Optional)

The server automatically creates the default admin on startup if the `Admin` collection is empty and `ADMIN_EMAIL` / `ADMIN_PASSWORD` are set in `server/.env`. You can also seed manually:

```bash
cd server
npm run seed
```

### 5. Run the Application

Open two terminals:

**Terminal 1 — Backend API:**
```bash
cd server
npm run dev
```

**Terminal 2 — Frontend Vite App:**
```bash
cd client
npm run dev
```

Open `http://localhost:5173` in Chrome/Edge (webcam `getUserMedia` works on `localhost` and HTTPS).

---

## API Endpoints

| Group | Method | Endpoint | Description |
| --- | --- | --- | --- |
| Auth | `POST` | `/api/auth/login` | Admin login & JWT token |
| Auth | `GET` | `/api/auth/me` | Get logged-in admin profile |
| Auth | `PUT` | `/api/auth/password` | Update admin password |
| Students | `POST` | `/api/students` | Register a new student |
| Students | `GET` | `/api/students` | List all students |
| Students | `GET` | `/api/students/:id` | Get single student |
| Students | `PUT` | `/api/students/:id` | Update student |
| Students | `DELETE` | `/api/students/:id` | Delete student & attendance |
| Face AI | `POST` | `/api/face/register` | Save 128-d face descriptor |
| Face AI | `GET` | `/api/face/descriptors` | Fetch registered descriptors & threshold |
| Attendance | `POST` | `/api/attendance/mark` | Server-verified attendance marking |
| Attendance | `GET` | `/api/attendance` | Filtered attendance records |
| Attendance | `GET` | `/api/attendance/today` | Today's attendance summary |
| Attendance | `GET` | `/api/attendance/student/:studentId` | Student attendance history |
| Attendance | `GET` | `/api/attendance/stats` | Dashboard KPIs & chart data |
| Attendance | `GET` | `/api/attendance/export` | Download CSV report |
| Settings | `GET` | `/api/settings` | Get AI recognition settings |
| Settings | `PUT` | `/api/settings` | Update AI recognition settings |

---

## Running Tests & Build Verification

```bash
# Run backend unit & API tests
cd server
npm test

# Build frontend for production
cd ../client
npm run build
```

---

## Demo Walkthrough for College Presentation

1. Sign in on `/login` using the admin credentials configured in `server/.env`.
2. Navigate to **Add Student** (`/students/add`) and create a student profile, then click **Save & Register Face**.
3. On **Face Registration** (`/face-registration`), start the webcam and click **Capture & Register Face** to extract and save the student's 128-d facial descriptor.
4. Open **Live AI Attendance** (`/live-attendance`) and click **Start Live Attendance**:
   - Present the registered student's face → shows name, roll number, confidence %, timestamp, and green **Attendance Marked PRESENT** confirmation.
   - Present the same student again → shows **Attendance Already Marked** (duplicate prevented).
   - Present an unregistered person → shows **Unknown Person Detected** (not marked).
   - Present two faces together → pauses and warns **Multiple Faces Detected**.
5. Open **Dashboard**, **Attendance Records** (filter & export CSV), and click any student to inspect **Student Attendance Details**.

