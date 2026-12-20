# CRUSH IT — Quick Notes Application

**Live App:** https://your-crush-it.onrender.com

CRUSH IT is a full-stack, interactive note-taking and productivity application that allows users to create, view, manage and delete notes through a responsive web interface.

## Features

- Add and create notes.
- View saved notes.
- Delete notes.
- Organize notes with categories.
- Search and manage notes.
- Responsive user interface.
- Persistent data storage using MongoDB Atlas.
- AI-powered note assistance.

## Technologies Used

- HTML5
- CSS3
- Vanilla JavaScript
- Three.js
- GSAP
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- Fetch API
- Google Gemini API
- Cloudinary

## API Routes

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/notes` | Retrieve notes |
| POST | `/api/notes` | Create a new note |
| DELETE | `/api/notes/:id` | Delete a note |

### Example POST Request

```json
{
  "text": "Buy milk"
}
```

## Run Locally

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd crush-it
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Configure environment variables

Create a `.env` file using `.env.example` and provide your MongoDB connection string and other required credentials.

### 4. Start the application

```bash
npm start
```

For local frontend development, open `frontend/index.html` using VS Code Live Server.

## Deployment

The application is deployed as a single web service on Render.

The Express backend serves the frontend, and MongoDB Atlas stores application data.

## Before Submission

- The live application should open without requiring sign-in.
- Users should be able to create and delete notes.
- Notes should persist in the database.
- API endpoints should work correctly.
- No passwords or API keys are exposed in the repository.

---

**CRUSH IT — Crush Tasks. Capture Thoughts.**