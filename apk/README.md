# Creative Studio — APK README

## App Name
**Creative Studio** — An interactive hobbies application featuring Drawing, Mandala Art, Makeup Artist, Dream Room Designer, Garden Creator, and Cute Pet Creator.

## Description
Creative Studio is a simple, relaxing, and fun-to-use app designed to help users explore creative hobbies at their own pace. Users can draw freely, color symmetric mandala patterns, style makeup looks on an interactive face template, save all finished artworks safely in a persistent gallery, track their mood before and after each activity, follow a 7-Day Challenge with priced Starter Lists, write in a private journal, take separate quizzes for every hobby, and view their overall progress — all with separate profiles for **Student (Me)** and **Teacher**.

## 5 Key Features
1. **Interactive Creative Studios** — Drawing Studio (Pencil, Brush, Marker, Eraser, color picker, brush size, opacity, paper modes), Mandala Art (Lotus Bloom, Starburst, Floral Lace click-to-fill designs with ring symmetry), and Makeup Artist Studio (skin tone, lipstick, eyeshadow, blush, hair color, eyeliner, shimmer toggle).
2. **Safe Save & Unified Gallery (`Ctrl+S`)** — Every artwork is saved separately in `localStorage` without overwriting old work, viewable in read-only side panels and preview modal, with individual **Download** and **Download All**.
3. **Separate User Profiles & Teacher Try Mode** — Built-in **Student (Me)** and **Teacher** profiles (plus `+ Profile`) keep everyone's artworks, journals, moods, quizzes, and 7-day challenge ticks completely isolated.
4. **7-Day Challenges & Priced Starter Lists** — Every one of the 6 hobbies includes a checkable Day 1–Day 7 challenge and a beginner **Starter List** with estimated material prices in **Rs**.
5. **Quizzes, Mood Tracker, Journal & Progress Page** — Friendly post-save quizzes for all hobbies (including 6-question feedback quizzes for Dream Room, Garden, and Cute Pet), before/after mood tracking, a personal Creative Journal, and a **Progress** dashboard.

## Sequence of Coding
1. **Project Structure (`index.html`, `style.css`, `app.js`)** — Set up semantic HTML layout, responsive CSS design system, and modular JavaScript event handlers.
2. **Core 3 Activities** — Built the Drawing HTML5 Canvas engine, click-to-fill SVG Mandala Art studio, and layered Canvas Makeup Artist face template.
3. **Save, Gallery & Shortcuts** — Added persistent `localStorage` galleries for each hobby, unified **My Gallery** page with filters, **Old Artwork Side Panels**, read-only preview modal, PNG downloads, and global **`Ctrl+S`**.
4. **Profiles & Engagement** — Implemented Student/Teacher profile isolation, **Teacher Try** mode, **Before & After Mood Tracker**, **Activity Completed** toast, and **Today's Daily Challenge**.
5. **Hub Pages, Quizzes & 7-Day Challenges** — Added **Home**, **Hobbies**, **Journal**, **Quiz**, and **Progress** pages, 6-question feedback quizzes, **Starter Lists with Rs prices**, and interactive **7-Day Challenges** for all 6 hobbies.

## Technical Aspects
- **Frontend:** HTML5, CSS3 (CSS variables, Flexbox, Grid, responsive media queries), Vanilla JavaScript (ES6+).
- **Graphics:** HTML5 `<canvas>` 2D API and interactive inline `<svg>`.
- **Persistence:** Browser `localStorage` partitioned by user profile ID.
- **No Build Dependencies:** Runs directly in any modern browser or via `http://localhost:5500`.

## Outcomes
- Express creativity across multiple hobbies in one calm, clutter-free workspace.
- Saved artworks remain safe across restarts and never overwrite earlier creations.
- Teachers and students can use the app independently without affecting each other's work.
- Mood Tracker, Journal, Quizzes, 7-Day Challenges, and Progress Page encourage consistent creative habits.

## How It Reaches the End User
- **Local Preview:** Open `hobbies-studio/index.html` or visit `http://localhost:5500`.
- **GitHub Repository:** `https://github.com/shreenithi25bsccs-bit/Demo11/tree/master/hobbies-studio`.
- **APK Packaging:** Can be wrapped into an Android APK via Capacitor/Android Studio or PWABuilder (GitHub Pages).

## Workflow
Home Page → Hobbies Page (7-Day Challenge + Starter List with Rs prices) → Start Activity → Before Mood → Create Artwork → Save to Gallery (`Ctrl+S`) → Complete Quiz → Activity Completed! → After Mood → Journal → My Gallery & Progress Page.

## Feature Enhancements
- Full interactive canvas designers for **Dream Room Designer**, **Garden Creator**, and **Cute Pet Creator**.
- Cloud sync / user authentication to share galleries across devices.
- Exportable **Progress Report** PDF and printable 7-Day Challenge certificates.
- Offline **PWA** support and Android **APK** build packaging.
