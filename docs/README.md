# Auri Technical Documentation

Welcome to the technical documentation for Auri, a generative desktop assistant for Ubuntu.

## Documentation Index

| Document | Description |
|----------|-------------|
| [Architecture](./architecture.md) | System design, layer breakdown, data flow |
| [Components](./components.md) | UI component specifications and design guidelines |
| [API Design](./api-design.md) | IPC protocols, LLM service, action handlers |
| [Tambo Integration](./tambo-integration.md) | Dynamic UI generation with Tambo |
| [Implementation Plan](./implementation-plan.md) | Phased development roadmap |

---

## Quick Links

### Getting Started
- [Project Setup](./implementation-plan.md#phase-1-project-foundation)
- [Development Workflow](./implementation-plan.md#phase-summary)

### Architecture
- [System Overview](./architecture.md#system-architecture)
- [Data Flow](./architecture.md#data-flow)
- [IPC Communication](./architecture.md#ipc-communication)

### Components
- [Domain Components](./components.md#domain-components-tambo-registered)
- [Component Design Guidelines](./components.md#component-design-guidelines)

### Integration
- [LLM Service](./api-design.md#llm-service-api)
- [Action Handlers](./api-design.md#action-handlers)
- [Tambo Registry](./tambo-integration.md#component-registration)

---

## Project Overview

### What is Auri?

Auri transforms passive screenshots into actionable workflows. When a user takes a screenshot, Auri:

1. **Detects** the new image file
2. **Spawns** a floating overlay widget
3. **Analyzes** the content using AI vision
4. **Renders** a dynamic UI based on content type
5. **Executes** user-confirmed actions

### Core Technologies

| Layer | Technology | Purpose |
|-------|------------|---------|
| Desktop | Electron | Cross-platform desktop app |
| UI | React + Tambo | Dynamic UI rendering |
| AI | Gemini 2.5 Flash Lite | Vision & classification |
| File System | chokidar | Screenshot detection |

### Supported Content Types

| Type | Component | Actions |
|------|-----------|---------|
| Events | EventToCalendar | Add to calendar |
| Checklists | ChecklistToTasks | Create tasks |
| Receipts | ReceiptToExpense | Log expense |
| Study Notes | NoteToFlashcards | Export flashcards |
| Unknown | GenericContent | Copy text, search |

---

## MVP Scope

For the hackathon demo:

- ✅ Watch screenshot folder
- ✅ Spawn overlay near cursor
- ✅ LLM classification + extraction
- ✅ Tambo dynamic UI rendering
- ✅ Two complete flows (Event + Checklist)
- ✅ Mock integrations acceptable

---

## Development Timeline

```
Day 1: Foundation + File Watcher + Overlay System
Day 2: LLM Integration + Tambo UI
Day 3: Actions + Polish + Demo
```

See [Implementation Plan](./implementation-plan.md) for detailed tasks.

---

## Contributing

### Adding New Content Types

1. Create component in `src/renderer/components/domain/`
2. Define schema with Zod
3. Register in `src/renderer/tambo/registry.ts`
4. Update LLM prompt with new classification
5. Add action handler if needed

See [Creating New Components](./tambo-integration.md#creating-new-components) for details.

### Code Style

- TypeScript strict mode
- Functional React components
- Zod for validation
- Consistent error handling

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────┐
│                  Ubuntu Desktop                      │
│  ┌─────────────┐                                    │
│  │ Screenshots │──────┐                             │
│  │   Folder    │      │                             │
│  └─────────────┘      ▼                             │
│              ┌────────────────┐                     │
│              │   Electron     │                     │
│              │  ┌──────────┐  │                     │
│              │  │ Watcher  │  │                     │
│              │  └────┬─────┘  │                     │
│              │       ▼        │                     │
│              │  ┌──────────┐  │    ┌─────────────┐  │
│              │  │ Overlay  │◀─┼───▶│   Gemini    │  │
│              │  │ Windows  │  │    │  2.5 Flash  │  │
│              │  └────┬─────┘  │    └─────────────┘  │
│              │       ▼        │                     │
│              │  ┌──────────┐  │                     │
│              │  │  React   │  │                     │
│              │  │ + Tambo  │  │                     │
│              │  └──────────┘  │                     │
│              └────────────────┘                     │
└─────────────────────────────────────────────────────┘
```

---

## Contact

For questions about this documentation or the Auri project, refer to the implementation plan or open an issue in the repository.
