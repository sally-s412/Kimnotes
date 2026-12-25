import { createFolder, quickNote, useApp, useT } from "../lib/store";
import { openCompose } from "../lib/compose";
import { openMarkdownPicker } from "../lib/mdFile";
import { closeMenu, showMenu } from "../lib/ui";
import {
  createDocument,
  createWhiteboard,
  importPdfFlow,
  photoNote,
} from "../lib/importers";
import {
  IcBoard,
  IcCompose,
  IcFileOpen,
  IcBook,
  IcCamera,
  IcDoc,
  IcFolder,
  IcPdf,
  IcPen,
  IcPlus,
} from "./Icons";

export function isTouchDevice() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

function CreateGrid({ folderId }: { folderId: string | null }) {
  const t = useT();
  const mod = navigator.platform.toLowerCase().includes("mac") ? "⌥" : "Alt+";
  const items = [
    { ic: <IcCompose />, label: t("quickNote"), sub: `${mod}N`, run: openCompose },
    {
      ic: <IcFileOpen />,
      label: t("mdOpen"),
      sub: "Markdown",
      run: () => void openMarkdownPicker(),
    },
    {
      ic: <IcPen />,
      label: t("quickHandwrite"),
      sub: "",
      run: () => void quickNote(),
    },
    {
      ic: <IcBook />,
      label: t("notebook"),
      sub: t("newNotebook"),
      run: () => useApp.setState({ studio: { mode: "create", folderId } }),
    },
    {
      ic: <IcFolder />,
      label: t("folder"),
      sub: t("newFolder"),
      run: () => void createFolder(folderId),
    },
    {
      ic: <IcPdf />,
      label: t("importPdf"),
      sub: "PDF",
      run: () => void importPdfFlow(folderId),
    },
    {
      ic: <IcDoc />,
      label: t("document"),
      sub: t("newDocument"),
      run: () => void createDocument(folderId),
    },
    {
      ic: <IcBoard />,
      label: t("whiteboard"),
      sub: "∞",
      run: () => void createWhiteboard(folderId),
    },
    ...(isTouchDevice()
      ? [
          {
            ic: <IcCamera />,
            label: t("takePhoto"),
            sub: "",
            run: () => void photoNote(),
          },
        ]
      : []),
  ];
  return (
    <div className="create-grid" role="menu" aria-label={t("createNew")}>
      {items.map((it) => (
        <button
          key={it.label}
          role="menuitem"
          className="create-item"
          onClick={() => {
            closeMenu();
            it.run();
          }}
        >
          <span className="ic">{it.ic}</span>
          {it.label}
          {it.sub && <small>{it.sub}</small>}
        </button>
      ))}
    </div>
  );
}

export function CreateButton({ folderId }: { folderId: string | null }) {
  const t = useT();
  return (
    <>
      {/* one tap to start typing: on phones this floats above "New" */}
      <button
        className="btn compose-fab"
        onClick={openCompose}
        aria-label={t("writeNote")}
        title={`${t("writeNote")} (⌥N)`}
        data-testid="compose-fab"
      >
        <IcCompose size={20} /> <span>{t("writeNote")}</span>
      </button>
      <button
        className="btn btn-primary create-btn"
        aria-haspopup="menu"
        onClick={(e) =>
          showMenu(
            e.currentTarget,
            null,
            <CreateGrid folderId={folderId} />,
            t("createNew"),
          )
        }
      >
        <IcPlus size={20} /> {t("createNew")}
      </button>
    </>
  );
}
