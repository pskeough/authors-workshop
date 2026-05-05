# AuthorsWorkshop

A full-stack AI-powered creative writing and manuscript editing suite. AuthorsWorkshop provides a unified workspace for drafting, structural analysis, character development, and stylistic emulation.

Built around Google's Gemini AI models, the application functions as a stateless client requiring users to provide their own API key dynamically. This architecture ensures complete isolation of user data and credentials.

## Features

- **Manuscript Analysis:** Run structural, thematic, and pacing analyses on full manuscripts.
- **Contextual Editor:** Revise chapters iteratively by injecting world-building context and style profiles into the AI prompt.
- **Style Analysis Engine:** A three-pass analytical pipeline that reverse-engineers an author's prose style from samples for highly accurate voice emulation.
- **Character Deep Dive:** Interactive character development workshop using parallel processing to rapidly generate psychological profiles.
- **Isolated User Storage:** Local JSON indexing and flat file storage for robust, per-user data isolation.

## Tech Stack
- **Backend:** Python, Flask, Flask-SQLAlchemy
- **Frontend:** Vanilla JS, HTML/CSS (Vite Build)
- **AI Integration:** Google GenAI SDK (Gemini & Imagen)

*Note: Developed as a portfolio project. See the [Project Report](PROJECT_REPORT.md) for deeper technical architecture details.*


---

[View Project on GitHub](https://github.com/pskeough/authors-workshop)


---

[View Project on GitHub](https://github.com/pskeough/authors-workshop)
