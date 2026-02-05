# Auri

> **AI-Powered Screenshot Assistant for Linux**
>
> Transform screenshots into actionable workflows with intelligent, context-aware interfaces.

<div align="center">

![Auri Demo](docs/assets/demo.gif)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-latest-47848F?logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev/)
[![Tambo](https://img.shields.io/badge/Tambo-AI-FF6B6B)](https://tambo.ai/)

</div>

---

## ✨ What is Auri?

Auri is a generative desktop assistant that **automatically processes screenshots** as you take them. Instead of manually extracting information, Auri:

1. 🔍 **Detects** screenshots instantly using file system monitoring
2. 🧠 **Analyzes** content using AI vision (Gemini 2.0 Flash)
3. 🎨 **Generates** custom interactive UIs based on what it sees
4. ⚡ **Enables** one-click actions (add to calendar, create tasks, log expenses, etc.)

**No manual file selection. No copying and pasting. Just screenshot and act.**

---

## 🎯 Current Features

### Supported Screenshot Types

| Type | What Auri Extracts | Available Actions |
|------|-------------------|-------------------|
| 🎫 **Event Flyers** | Title, date, time, location, organizer | Add to calendar, plan journey |
| ✅ **Checklists** | List items, priorities, due dates | Create tasks, mark complete |
| 🧾 **Receipts** | Merchant, total, items, category | Log expense, track spending |
| 📚 **Study Notes** | Topics, concepts, Q&A pairs | Generate flashcards, export |
| 🗺️ **Destinations** | Address, coordinates | Plan journey, open maps, add travel time |
| 📄 **Generic** | Text content, summary | Copy text, search web |

### Key Capabilities

- **🎨 Generative UI**: Dynamic components rendered based on content type (powered by [Tambo](https://tambo.ai/))
- **💬 Conversational Editing**: Chat with AI to refine extracted data in real-time
- **🗺️ Journey Planning**: Integrated maps with route calculation and travel time estimates
- **✏️ Inline Editing**: All extracted fields are editable with click-to-edit interface
- **📱 Overlay Windows**: Floating, frameless windows that appear near your cursor
- **🔒 Privacy-Focused**: Local processing, no persistent storage of screenshots

---

## 🚀 Quick Start

### Prerequisites

- **OS**: Ubuntu 20.04+ (or other Linux distribution)
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/auri.git
cd auri

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env and add your Gemini API key
```

### Configuration

Create a `.env` file with your API key:

```bash
# Required: Gemini API key for vision analysis
GEMINI_API_KEY=your-api-key-here

# Optional overrides
SCREENSHOT_DIR=~/Pictures/Screenshots
OVERLAY_WIDTH=360
OVERLAY_HEIGHT=420
```

Get a free Gemini API key at: https://ai.google.dev/

### Development

```bash
# Start development server
npm run dev

# This runs both:
# - Vite dev server (React frontend)
# - Electron main process (desktop app)
```

The app will launch and start monitoring `~/Pictures/Screenshots/`. Take a screenshot and watch Auri in action!

### Build for Production

```bash
# Build the app
npm run build

# Package as distributable
npm run package

# Output: dist/auri-{version}-{platform}.{ext}
```

---

## 📖 How It Works

```
┌─────────────────────────────────────────────────────────┐
│  1. You take a screenshot (Print Screen)                │
│     └─→ Saved to ~/Pictures/Screenshots/               │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  2. Auri detects the new file (chokidar watcher)        │
│     └─→ Spawns floating overlay near your cursor       │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  3. AI analyzes screenshot (Gemini Vision API)          │
│     └─→ Classifies type: event, receipt, checklist...  │
│     └─→ Extracts structured data: dates, prices, etc.  │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  4. Tambo generates custom UI based on content          │
│     └─→ Selects appropriate component (EventToCalendar) │
│     └─→ Renders with extracted data as props           │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  5. You interact with the UI                            │
│     └─→ Edit fields (click to edit)                    │
│     └─→ Chat with AI to refine data                    │
│     └─→ Click action button (Add to Calendar)          │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  6. Action executes                                     │
│     └─→ Calendar event created (.ics file opens)       │
│     └─→ Success feedback shown                         │
│     └─→ Overlay dismisses                              │
└─────────────────────────────────────────────────────────┘
```

---

## 🎨 Architecture

### Tech Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Desktop** | Electron | Cross-platform desktop framework |
| **UI** | React 18 | Component-based interface |
| **Generative UI** | Tambo | AI-driven dynamic component rendering |
| **Vision AI** | Gemini 2.0 Flash | Screenshot content analysis |
| **Build** | Vite | Fast development and bundling |
| **File Watcher** | Chokidar | Real-time screenshot detection |
| **Maps** | Leaflet + OSM | Journey planning and visualization |
| **Validation** | Zod | Runtime type checking |

### Project Structure

```
auri/
├── src/
│   ├── main/                    # Electron main process
│   │   ├── main.ts              # App entry point
│   │   ├── watcher.ts           # Screenshot file watcher
│   │   ├── windowManager.ts     # Overlay window management
│   │   ├── preload.ts           # Preload script (IPC bridge)
│   │   └── services/            # Backend services
│   │       ├── llm.ts           # Gemini vision integration
│   │       ├── geocoding.ts     # Address → coordinates
│   │       └── actions.ts       # Action execution handlers
│   │
│   ├── renderer/                # React frontend
│   │   ├── App.tsx              # Root component
│   │   ├── components/          # UI components
│   │   │   ├── domain/          # Domain-specific components
│   │   │   │   ├── EventToCalendar.tsx
│   │   │   │   ├── ChecklistToTasks.tsx
│   │   │   │   ├── ReceiptToExpense.tsx
│   │   │   │   ├── NoteToFlashcards.tsx
│   │   │   │   ├── JourneyPlanner.tsx
│   │   │   │   └── GenericContent.tsx
│   │   │   └── shared/          # Reusable UI components
│   │   │       ├── ActionBar.tsx
│   │   │       ├── EditableField.tsx
│   │   │       └── MapEmbed.tsx
│   │   ├── tambo/               # Tambo integration
│   │   │   └── registry.ts      # Component registration
│   │   └── styles/              # CSS/styling
│   │
│   └── shared/                  # Shared types & constants
│       ├── types.ts
│       └── actionIds.ts
│
├── docs/                        # Documentation
│   ├── DOCUMENTATION.md         # Complete user documentation
│   └── NEW_FEATURES_ROADMAP.md  # Future feature ideas
│
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md
```

---

## 🎯 Example Use Cases

### 1. Event Planning Made Easy

```
📸 Screenshot a concert flyer
  ↓
🎨 Auri shows: EventToCalendar component
  ├─ Title: "Kendrick Lamar Concert"
  ├─ Date: March 15, 2025
  ├─ Time: 8:00 PM
  └─ Location: Madison Square Garden, NYC
  ↓
💬 You: "Plan my journey there"
  ↓
🗺️ Auri opens: JourneyPlanner component
  ├─ Shows map with route
  ├─ Calculates travel time (45 min)
  └─ Offers to add travel time to calendar
  ↓
✅ Click "Add to Calendar"
  └─ Event + travel time added!
```

### 2. Expense Tracking Simplified

```
📸 Screenshot restaurant receipt
  ↓
🎨 Auri shows: ReceiptToExpense component
  ├─ Merchant: "Joe's Pizza"
  ├─ Total: $34.50
  ├─ Date: Feb 5, 2025
  ├─ Items: [Pizza x2, Salad, Drink]
  └─ Category: "Food & Dining"
  ↓
✅ Click "Log Expense"
  └─ Expense tracked!
```

### 3. Study Smarter with Flashcards

```
📸 Screenshot textbook page with definitions
  ↓
🎨 Auri shows: NoteToFlashcards component
  ├─ Topic: "Cell Biology"
  ├─ Card 1: Mitochondria → Powerhouse of cell
  ├─ Card 2: Ribosomes → Protein synthesis
  └─ Card 3: DNA → Genetic material
  ↓
💬 You: "Add a card for chloroplasts"
  ↓
🤖 Tambo adds: Card 4: Chloroplasts → Photosynthesis
  ↓
✅ Click "Export Flashcards"
  └─ Flashcards saved as JSON!
```

---

## 🛠️ Extending Auri

Auri is built to be extensible. Adding a new domain action takes just 5 steps:

### 1. Create a Component

```typescript
// src/renderer/components/domain/MyComponent.tsx
export interface MyComponentProps {
  title: string;
  data: string[];
}

export function MyComponent({ title, data }: MyComponentProps) {
  return (
    <div className="domain-component">
      <h2>{title}</h2>
      {/* Your UI */}
    </div>
  );
}
```

### 2. Define a Schema

```typescript
// src/renderer/tambo/registry.ts
const mySchema = z.object({
  title: z.string(),
  data: z.array(z.string()),
});
```

### 3. Register with Tambo

```typescript
export const tamboComponents: TamboComponent[] = [
  {
    name: 'MyComponent',
    description: 'Use this component when...',
    component: MyComponent,
    propsSchema: mySchema,
  },
  // ... other components
];
```

### 4. Update LLM Prompt

Add your component to the classification prompt in `src/main/services/llm.ts`

### 5. Implement Actions

Add action handlers in `src/main/services/actions.ts`

**Full guide:** See [DOCUMENTATION.md](docs/DOCUMENTATION.md#extending-auri)

---

## 🗺️ Roadmap

### ✅ Completed (v0.1)
- [x] Screenshot detection and overlay system
- [x] AI vision classification (Gemini)
- [x] Tambo generative UI integration
- [x] Event to calendar conversion
- [x] Checklist to tasks
- [x] Receipt to expense logging
- [x] Study notes to flashcards
- [x] Journey planning with maps

### 🚧 In Progress (v0.2)
- [ ] Local Tambo deployment (eliminate network latency)
- [ ] Multi-window architecture (dockable panels)
- [ ] Expanded domain types (see NEW_FEATURES_ROADMAP.md)
- [ ] Real integrations (Google Calendar, Todoist, etc.)
- [ ] Settings UI and customization

### 🔮 Future (v1.0+)
- [ ] Screenshot search ("Show me all recipes I've saved")
- [ ] Smart collections (auto-organize by type/tags)
- [ ] Cross-platform support (macOS, Windows)
- [ ] Plugin system for third-party extensions
- [ ] Local LLM support (Ollama for offline use)
- [ ] Voice command integration
- [ ] Team collaboration features

**See the full roadmap:** [NEW_FEATURES_ROADMAP.md](docs/NEW_FEATURES_ROADMAP.md)

---

## 📚 Documentation

- **[Complete Documentation](docs/DOCUMENTATION.md)** - Architecture, API reference, troubleshooting
- **[New Features Roadmap](docs/NEW_FEATURES_ROADMAP.md)** - Upcoming features and creative ideas

---

## 🤝 Contributing

Contributions are welcome! Here's how you can help:

1. **Report bugs** - Open an issue with reproduction steps
2. **Suggest features** - Share your ideas in discussions
3. **Submit PRs** - Fork, create a feature branch, and submit
4. **Improve docs** - Fix typos, add examples, clarify instructions
5. **Share use cases** - Tell us how you're using Auri!

**Code of Conduct:** Be respectful, inclusive, and constructive.

---

## 🐛 Troubleshooting

### Overlay doesn't appear
- Verify screenshot directory: `ls ~/Pictures/Screenshots/`
- Check console for errors: `npm run dev`
- Ensure watcher is active (look for "Watching for screenshots..." log)

### LLM analysis fails
- Check API key: `echo $GEMINI_API_KEY`
- Verify API quota/limits
- Test with: `curl https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY`

### Actions don't work
- Check browser console (F12 in overlay)
- Verify action ID is registered in `src/shared/actionIds.ts`
- Look for IPC errors in main process console

**Full troubleshooting guide:** [DOCUMENTATION.md#troubleshooting](docs/DOCUMENTATION.md#troubleshooting)

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

Built with amazing open-source tools:

- [Electron](https://www.electronjs.org/) - Desktop framework
- [React](https://react.dev/) - UI library
- [Tambo](https://tambo.ai/) - Generative UI framework
- [Gemini](https://ai.google.dev/) - Vision AI by Google
- [Leaflet](https://leafletjs.com/) - Interactive maps
- [Chokidar](https://github.com/paulmillr/chokidar) - File watching
- [Vite](https://vitejs.dev/) - Build tool
- [Zod](https://zod.dev/) - Schema validation

---

## ⭐ Star History

If you find Auri useful, consider giving it a star! It helps others discover the project.

---

<div align="center">

**Made with ❤️ for productivity enthusiasts**

[Report Bug](https://github.com/your-org/auri/issues) · [Request Feature](https://github.com/your-org/auri/issues) · [Discussions](https://github.com/your-org/auri/discussions)

</div>
