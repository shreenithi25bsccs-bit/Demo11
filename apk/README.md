# HobbyHunt — APK README

## App Name
**HobbyHunt** — A Flutter mobile app for exploring creative hobbies: Drawing, Mandala Art, Makeup Artist, Dream Room Designer, Garden Creator, and Cute Pet Creator.

**Chest No:** 1021

## Description
HobbyHunt is a calm, fun, offline-first Android app that helps users explore creative hobbies at their own pace. Users can draw freely with pencil, brush, marker and eraser, color symmetric mandala patterns, style makeup looks on an interactive face, design a dream room, create a garden, and customize a cute pet. Every finished creation can be saved safely to **My Gallery**, followed by a friendly hobby quiz and an **Activity Completed!** celebration. Users can also track their mood before and after each activity, write in a private **Creative Journal**, follow a checkable **7-Day Challenge** with a priced **Starter List** for every hobby, and view overall stats on the **Progress** page — all with separate profiles for **Student (Me)** and **Teacher** (plus custom profiles).

## 5 Key Features
1. **Six Interactive Creative Studios** — **Drawing Studio** (pencil, brush, marker, eraser, color palette, brush size, opacity, paper modes, undo, new drawing), **Mandala Art** (Lotus Bloom, Starburst, Floral Lace designs with tap-to-fill petals, whole-ring fill, undo, new design), **Makeup Artist** (skin tone, hair color, lipstick, eyeshadow, blush strength, eyeliner, shimmer), **Dream Room Designer** (room styles, wall colors, fairy lights, plants, rug, wall art, reading corner), **Garden Creator** (garden styles, flower color themes, stone path, wooden bench, fountain, lanterns), and **Cute Pet Creator** (puppy, kitten, bunny, hamster with fur colors, accessories and backgrounds).
2. **Safe Save & Unified My Gallery** — Every artwork is captured as a PNG and saved separately without overwriting older work. **My Gallery** shows all saved artworks with hobby filters, timestamps and a read-only preview dialog with delete option; each studio also shows an **Old Artworks** strip. Saving opens the hobby's friendly quiz automatically.
3. **Separate User Profiles & Teacher Try Mode** — Built-in **Student (Me)** and **Teacher** profiles plus **+ Add Profile** keep each person's artworks, journals, moods, quiz answers and 7-Day Challenge ticks completely isolated. **Teacher Try** switches to the Teacher profile in one tap.
4. **7-Day Challenges & Priced Starter Lists** — Every one of the 6 hobbies includes a checkable Day 1–Day 7 challenge with progress bar and a beginner **Starter List** with estimated material prices in **Rs**, saved separately per profile (42 total challenge days).
5. **Quizzes, Mood Tracker, Journal, Daily Challenge & Progress** — Friendly quizzes for all hobbies (2–3 questions for Drawing, Mandala and Makeup; 6-question feedback quizzes for Dream Room, Garden and Cute Pet) with **Activity Completed!** dialog, before/after **Mood Tracker** check-ins, private **Creative Journal**, **Today's Daily New Design** prompt, light/dark theme, and a **Progress** dashboard with artwork, quiz, mood, journal and challenge stats.

## Sequence of Coding
1. **Project Setup & Theme** — Replaced the Flutter starter template with the **Creative Studio** project (`pubspec.yaml`, app name, package id `com.example.creative_studio`, Android label), created Material 3 light and dark themes in `lib/theme/app_theme.dart`, and set up `lib/main.dart` and `lib/app.dart` with the 5-tab navigation shell (`Home`, `Hobbies`, `Create`, `Gallery`, `Progress`).
2. **Models, Content & Offline Store** — Added data models (`lib/models/models.dart`), all hobby content, 7-Day Challenges, Starter Lists, quizzes and daily challenges (`lib/models/content.dart`), and `AppStore` (`lib/services/app_store.dart`) using `SharedPreferences` partitioned by profile id.
3. **Core Studios** — Built the Drawing canvas engine (`drawing_screen.dart`), interactive tap-to-fill Mandala studio (`mandala_screen.dart`), and layered Makeup Artist face template (`makeup_screen.dart`) using `CustomPainter` and `RepaintBoundary` PNG capture.
4. **Designer Studios & Saving** — Added full interactive **Dream Room Designer**, **Garden Creator**, and **Cute Pet Creator** classrooms with custom painters, option chips and PNG capture; added shared save-and-quiz flow, artwork preview, profile management, and quiz dialogs.
5. **Hub Pages & Engagement** — Added **Home** quick actions, daily challenge and Mood Tracker; **Hobbies** page with per-hobby cards, 7-Day Challenge and Starter List detail screens; **My Gallery** with filters; **Creative Journal**; **Quiz Hub** for all 6 hobbies; **Progress** dashboard with per-hobby breakdown and profile switching/adding.
6. **Test & Release** — Verified with `flutter analyze` (0 issues) and `flutter test` (4 tests passing), built the web preview (`flutter build web`) served at `http://localhost:8081`, and built the signed release APK (`flutter build apk --release`) copied to `apk/CreativeStudio.apk`.

## Technical Aspects
- **Framework & Language:** Flutter 3.50.4, Dart 3.14.4.
- **UI & Design:** Material 3 (`material_ui`), light + dark themes with `ColorScheme.fromSeed`, responsive scrollable layouts, 5-tab `NavigationBar`, `IndexedStack` tab shell.
- **Graphics:** `CustomPainter` vector drawing for all six studios (smooth quadratic strokes, polar-coordinate mandala hit-testing, layered stylized face, room, garden and pet illustrations); `RepaintBoundary.toImage()` PNG capture for saving artworks.
- **State Management:** `ChangeNotifier` store exposed through a custom `InheritedNotifier` (`AppScope`).
- **Local Persistence:** `shared_preferences` JSON storage keyed per profile (`cs_<profileId>_...`) for artworks (base64 PNG), journal entries, mood check-ins, quiz answers and 7-Day Challenge progress. Fully offline, no login required.
- **Testing & Quality:** `flutter_test` widget + unit tests covering navigation shell, per-profile artwork isolation, persistence of journal/quizzes/challenges/moods, and adding profiles; `flutter analyze` passes with 0 issues.
- **Build & Release:** `flutter build apk --release` with Android SDK 36 / JDK 17; package id `com.example.creative_studio`; APK size ~49.66 MB.

## Outcomes
- Users can express creativity across six hobbies in one calm, kid-friendly workspace.
- Saved artworks remain safe across app restarts and never overwrite earlier creations; every save is paired with a friendly quiz.
- Teachers and students can use the same device independently without mixing artworks, journals, moods, quizzes or challenge progress.
- Mood Tracker, Journal, Quizzes, 7-Day Challenges and the Progress page encourage consistent creative habits.
- The app works fully offline and is delivered as an installable Android APK ready for classroom and personal use.

## How It Reaches the End User
- **Android APK:** `apk/CreativeStudio.apk` (~49.66 MB) — copy to an Android phone and install (enable "Install unknown apps" if prompted).
- **Localhost Web Preview:** `http://localhost:8081/` (Flutter web build served from `Source-Code/build/web`).
- **Source & Build:** Flutter project in `Source-Code/`; run `flutter pub get` then `flutter run`, or rebuild with `flutter build apk --release`.
- **GitHub Repository:** `https://github.com/shreenithi25bsccs-bit/Demo11`

## Workflow
Home Page → Hobbies Page (open 7-Day Challenge + Starter List with Rs prices) → Start any studio (Drawing / Mandala / Makeup / Dream Room / Garden / Cute Pet) → Set Before Mood in Mood Tracker → Create Artwork → Save to My Gallery → Friendly Quiz → "Activity Completed!" celebration → Set After Mood → Write in Creative Journal → View / preview saved artwork in My Gallery → Track stats in Progress Page.

## Feature Enhancements
- Optional cloud sync / user authentication to share galleries across devices.
- Exportable **Progress Report** PDF and printable 7-Day Challenge certificates.
- Download artworks from the gallery to the phone's photo library / share sheet.
- Sound effects and celebration confetti on completing a 7-Day Challenge.
- Custom app icon, splash screen and Play Store app bundle (`.aab`) packaging.
