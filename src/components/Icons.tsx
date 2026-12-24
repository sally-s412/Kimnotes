// Consistent 24px stroke icon set (1.7px stroke, round caps) drawn for KimNotes.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function I({ size = 22, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const IcFolder = (p: P) => <I {...p}><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></I>;
export const IcFolderFill = (p: P) => (
  <svg width={p.size ?? 30} height={p.size ?? 30} viewBox="0 0 32 32" aria-hidden="true">
    <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h6.2l2.6 2.6h12.2A2.5 2.5 0 0 1 29 11.1v13.4a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 3 24.5z" fill="var(--folder-back)" />
    <path d="M3 12.5A2.5 2.5 0 0 1 5.5 10h21a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 3 24.5z" fill="var(--folder-front)" />
  </svg>
);
export const IcBook = (p: P) => <I {...p}><path d="M4 5.5c2.7-1 5.4-1 8 .8 2.6-1.8 5.3-1.8 8-.8v12.8c-2.7-1-5.4-1-8 .8-2.6-1.8-5.3-1.8-8-.8z" /><path d="M12 6.3v12.8" /></I>;
export const IcClock = (p: P) => <I {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></I>;
export const IcHeart = (p: P) => <I {...p}><path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z" /></I>;
export const IcHeartFill = (p: P) => <I {...p} fill="currentColor"><path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z" /></I>;
export const IcTrash = (p: P) => <I {...p}><path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12M10 10.5v6M14 10.5v6" /></I>;
export const IcSearch = (p: P) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></I>;
export const IcPlus = (p: P) => <I {...p}><path d="M12 5v14M5 12h14" /></I>;
export const IcClose = (p: P) => <I {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></I>;
export const IcMore = (p: P) => <I {...p}><circle cx="5.5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="18.5" cy="12" r="1" fill="currentColor" /></I>;
export const IcChevDown = (p: P) => <I {...p}><path d="m7 10 5 5 5-5" /></I>;
export const IcChevLeft = (p: P) => <I {...p}><path d="m14.5 6-6 6 6 6" /></I>;
export const IcChevRight = (p: P) => <I {...p}><path d="m9.5 6 6 6-6 6" /></I>;
export const IcGear = (p: P) => <I {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.5A7.6 7.6 0 0 0 6.9 6.5L4.6 5.6l-2 3.4 2 1.5a7.7 7.7 0 0 0 0 3l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 0 0 2.6 1.5l.5 2.5h4l.5-2.5a7.6 7.6 0 0 0 2.6-1.5l2.3.9 2-3.4z" /></I>;
export const IcGrid = (p: P) => <I {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></I>;
export const IcList = (p: P) => <I {...p}><path d="M9 6.5h11M9 12h11M9 17.5h11" /><circle cx="5" cy="6.5" r=".9" fill="currentColor" /><circle cx="5" cy="12" r=".9" fill="currentColor" /><circle cx="5" cy="17.5" r=".9" fill="currentColor" /></I>;
export const IcSort = (p: P) => <I {...p}><path d="M7 5v14M4 8l3-3 3 3M17 19V5M14 16l3 3 3-3" /></I>;
export const IcUndo = (p: P) => <I {...p}><path d="M9 14 4.5 9.5 9 5" /><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" /></I>;
export const IcRedo = (p: P) => <I {...p}><path d="m15 14 4.5-4.5L15 5" /><path d="M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3" /></I>;
export const IcPen = (p: P) => <I {...p}><path d="M14.5 5.5 18.5 9.5 9 19H5v-4z" /><path d="m12.5 7.5 4 4" /></I>;
export const IcFountain = (p: P) => <I {...p}><path d="m15 4 5 5-7.5 7.5L8 18l-3 1 1-3 1.5-4.5z" /><path d="m7.5 11.5 5 5M10.5 13.5l-2.5 2.5" /></I>;
export const IcBallpoint = (p: P) => <I {...p}><path d="M16.5 4.5 19.5 7.5 8.5 18.5 4.5 19.5 5.5 15.5z" /><path d="M14.5 6.5l3 3" /></I>;
export const IcBrush = (p: P) => <I {...p}><path d="M19.5 4.5c-2 1-8 6.5-9.5 8.5l1.5 1.5c2-1.5 7.5-7.5 8-10z" /><path d="M9 14c-2 0-3.5 1.5-3.5 3.5 0 1-.8 1.8-1.8 2 2 .8 5.8.7 6.8-1.8.5-1.2.2-2.7-1.5-3.7z" /></I>;
export const IcHighlighter = (p: P) => <I {...p}><path d="m14 4.5 5.5 5.5-7 7-5.5-5.5z" /><path d="m7 11.5-2 5.5 2 2 5.5-2" /><path d="M4 21h8" strokeWidth={2.4} stroke="var(--hl-swatch, #F5C518)" /></I>;
export const IcEraser = (p: P) => <I {...p}><path d="m14 4.5 6 6-8.5 8.5H7.5l-4-4z" /><path d="M9 9.5l6 6M12 19h8" /></I>;
export const IcLasso = (p: P) => <I {...p} strokeDasharray="2.6 2.6"><ellipse cx="12" cy="10.5" rx="8" ry="6" /><path d="M8 16c-1 2 0 4 2 4" strokeDasharray="0" /></I>;
export const IcShapes = (p: P) => <I {...p}><rect x="3.5" y="9.5" width="9" height="9" rx="1" /><circle cx="15.5" cy="8.5" r="5" /></I>;
export const IcRect = (p: P) => <I {...p}><rect x="4.5" y="5.5" width="15" height="13" rx="1" /></I>;
export const IcCircle = (p: P) => <I {...p}><circle cx="12" cy="12" r="7.5" /></I>;
export const IcTriangle = (p: P) => <I {...p}><path d="M12 5 20 19H4z" /></I>;
export const IcDiamond = (p: P) => <I {...p}><path d="M12 3.5 20.5 12 12 20.5 3.5 12z" /></I>;
export const IcLine = (p: P) => <I {...p}><path d="M5 19 19 5" /></I>;
export const IcArrow = (p: P) => <I {...p}><path d="M5 19 19 5M10 5h9v9" /></I>;
export const IcText = (p: P) => <I {...p}><path d="M5.5 6.5V5h13v1.5M12 5v14M9.5 19h5" /></I>;
export const IcImage = (p: P) => <I {...p}><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m20.5 15.5-4.5-4.5-8 8" /></I>;
export const IcMic = (p: P) => <I {...p}><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3M9 20.5h6" /></I>;
export const IcSticky = (p: P) => <I {...p}><path d="M5 4.5h14v9.5l-5.5 5.5H5z" /><path d="M13.5 19.5V14H19" /></I>;
export const IcSticker = (p: P) => <I {...p}><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5c-4.7 0-8.5-3.8-8.5-8.5z" /><path d="M9 14.5c1.6 1.4 4.4 1.4 6 0" /><circle cx="9" cy="10.5" r=".8" fill="currentColor" /></I>;
export const IcHand = (p: P) => <I {...p}><path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14c0 3.6-2.6 6.5-6 6.5-2.3 0-3.7-1-5-3l-2.4-3.8a1.4 1.4 0 0 1 2.2-1.7L8 13.5" /></I>;
export const IcCheck = (p: P) => <I {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></I>;
export const IcShare = (p: P) => <I {...p}><path d="M12 15V4M8 7.5 12 3.5l4 4M5.5 12.5V18a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5.5" /></I>;
export const IcDoc = (p: P) => <I {...p}><path d="M7 3.5h7l4.5 4.5v12.5H7a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 7 3.5z" /><path d="M14 3.5V8h4.5M9 12.5h6M9 16h6" /></I>;
export const IcPdf = (p: P) => <I {...p}><path d="M7 3.5h7l4.5 4.5v12.5H7a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 7 3.5z" /><path d="M14 3.5V8h4.5" /><path d="M8.5 16.5v-4h1.2a1.2 1.2 0 0 1 0 2.4H8.5M12.5 16.5v-4h1a2 2 0 0 1 0 4zM16.5 12.5h-1.5v4M15 14.5h1.2" strokeWidth={1.2} /></I>;
export const IcBolt = (p: P) => <I {...p}><path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12z" /></I>;
export const IcBoard = (p: P) => <I {...p}><rect x="3.5" y="4.5" width="17" height="12" rx="1.5" /><path d="M12 16.5v3M8 20.5h8M7 12l3-3 2 2 4-4" /></I>;
export const IcBookmark = (p: P) => <I {...p}><path d="M7 4h10v16l-5-3.5L7 20z" /></I>;
export const IcBookmarkFill = (p: P) => <I {...p} fill="currentColor"><path d="M7 4h10v16l-5-3.5L7 20z" /></I>;
export const IcPin = (p: P) => <I {...p}><path d="M9 4h6l-1 5 3.5 3.5v1.5h-11v-1.5L10 9z" /><path d="M12 14v6" /></I>;
export const IcCopy = (p: P) => <I {...p}><rect x="8" y="8" width="11.5" height="11.5" rx="2" /><path d="M16 8V6a1.5 1.5 0 0 0-1.5-1.5h-8A1.5 1.5 0 0 0 5 6v8a1.5 1.5 0 0 0 1.5 1.5H8" /></I>;
export const IcMove = (p: P) => <I {...p}><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /><path d="M10 13h6M13.5 10.5 16 13l-2.5 2.5" /></I>;
export const IcEdit = (p: P) => <I {...p}><path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></I>;
export const IcTag = (p: P) => <I {...p}><path d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5l8 8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0z" /><circle cx="8" cy="8" r="1.3" /></I>;
export const IcRestore = (p: P) => <I {...p}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" /><path d="M4.5 4.5V9H9" /></I>;
export const IcPalette = (p: P) => <I {...p}><path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.6 1.8-1.6h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.7 16.7 3.5 12 3.5z" /><circle cx="7.5" cy="11.5" r="1" fill="currentColor" /><circle cx="10" cy="7.5" r="1" fill="currentColor" /><circle cx="14.5" cy="7.5" r="1" fill="currentColor" /></I>;
export const IcLayers = (p: P) => <I {...p}><path d="m12 4 8.5 4.5L12 13 3.5 8.5z" /><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" /></I>;
export const IcLock = (p: P) => <I {...p}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></I>;
export const IcUnlock = (p: P) => <I {...p}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5" /></I>;
export const IcRotate = (p: P) => <I {...p}><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" /><path d="M19.5 4.5V9H15" /></I>;
export const IcSidebar = (p: P) => <I {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /></I>;
export const IcThumbs = (p: P) => <I {...p}><rect x="3.5" y="3.5" width="6" height="7.5" rx="1" /><rect x="3.5" y="13" width="6" height="7.5" rx="1" /><path d="M13 5h7.5M13 9h5M13 14.5h7.5M13 18.5h5" /></I>;
export const IcFocus = (p: P) => <I {...p}><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" /></I>;
export const IcEye = (p: P) => <I {...p}><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></I>;
export const IcZoomIn = (p: P) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4M8.5 11h5M11 8.5v5" /></I>;
export const IcZoomOut = (p: P) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4M8.5 11h5" /></I>;
export const IcPlay = (p: P) => <I {...p} fill="currentColor"><path d="M8 5.5v13l10.5-6.5z" /></I>;
export const IcPause = (p: P) => <I {...p}><path d="M8.5 5.5v13M15.5 5.5v13" strokeWidth={2.6} /></I>;
export const IcStop = (p: P) => <I {...p} fill="currentColor"><rect x="6.5" y="6.5" width="11" height="11" rx="2" /></I>;
export const IcUpload = (p: P) => <I {...p}><path d="M12 16V4.5M7.5 9 12 4.5 16.5 9M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" /></I>;
export const IcDownload = (p: P) => <I {...p}><path d="M12 4.5V16M7.5 11.5 12 16l4.5-4.5M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" /></I>;
export const IcCamera = (p: P) => <I {...p}><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2h5.4l1.5 2h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.5" r="3.5" /></I>;
export const IcSplit = (p: P) => <I {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M12 4.5v15" /></I>;
export const IcCloudOff = (p: P) => <I {...p}><path d="M7 18.5h10.5a3.5 3.5 0 0 0 .7-6.9A5.5 5.5 0 0 0 8 9.3 4.6 4.6 0 0 0 7 18.5z" /><path d="m4 4 16 16" /></I>;
export const IcAlert = (p: P) => <I {...p}><path d="M12 4 21 19.5H3z" /><path d="M12 10v4.5M12 17.2v.3" /></I>;
export const IcMenu = (p: P) => <I {...p}><path d="M4.5 7h15M4.5 12h15M4.5 17h15" /></I>;
export const IcBold = (p: P) => <I {...p} strokeWidth={2.2}><path d="M7.5 5h5.5a3.5 3.5 0 0 1 0 7H7.5zM7.5 12h6.5a3.5 3.5 0 0 1 0 7H7.5z" /></I>;
export const IcItalic = (p: P) => <I {...p}><path d="M14 5h-4M14 19h-4M13.5 5l-3 14" /></I>;
export const IcUnderline = (p: P) => <I {...p}><path d="M7.5 4.5V11a4.5 4.5 0 0 0 9 0V4.5M5.5 20h13" /></I>;
export const IcChecklist = (p: P) => <I {...p}><rect x="3.5" y="4.5" width="5" height="5" rx="1" /><path d="m4.5 16 1.5 1.5 3-3M11.5 7h9M11.5 16h9" /></I>;
export const IcBullets = IcList;
export const IcHeading = (p: P) => <I {...p}><path d="M6 5v14M18 5v14M6 12h12" /></I>;
export const IcAudioWave = (p: P) => <I {...p}><path d="M4 10v4M8 6.5v11M12 9v6M16 5v14M20 10v4" /></I>;
export const IcKeyboard = (p: P) => <I {...p}><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14.5h10" /></I>;
export const IcGlobe = (p: P) => <I {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.7 3.5 5.5 3.5 8.5s-1 5.8-3.5 8.5c-2.5-2.7-3.5-5.5-3.5-8.5s1-5.8 3.5-8.5z" /></I>;
export const IcSun = (p: P) => <I {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></I>;
export const IcMoon = (p: P) => <I {...p}><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" /></I>;
export const IcStar = (p: P) => <I {...p}><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" /></I>;
export const IcStarFill = (p: P) => <I {...p} fill="currentColor"><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" /></I>;
export const IcTable = (p: P) => <I {...p}><rect x="3.5" y="5" width="17" height="14" rx="1.5" /><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14M15 5v14" /></I>;
export const IcLink = (p: P) => <I {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></I>;
export const IcStrike = (p: P) => <I {...p}><path d="M5 12h14M16 7.5c-.6-1.6-2.2-2.5-4.2-2.5-2.4 0-4.1 1.3-4.1 3.1 0 1.3.8 2.2 2.4 2.9M8 16.5c.6 1.6 2.3 2.5 4.3 2.5 2.5 0 4.2-1.3 4.2-3.2 0-.6-.2-1.2-.5-1.6" /></I>;
export const IcCode = (p: P) => <I {...p}><path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13" /></I>;
export const IcMarker = (p: P) => <I {...p}><path d="m14.5 5 4.5 4.5-7.5 7.5H7v-4.5zM5 20h14" /></I>;
export const IcQuote = (p: P) => <I {...p}><path d="M6 17c-1-1-1.5-2.3-1.5-3.8C4.5 10 6.6 7.6 9.5 7M14 17c-1-1-1.5-2.3-1.5-3.8 0-3.2 2.1-5.6 5-6.2" /></I>;
export const IcDivider = (p: P) => <I {...p}><path d="M4 12h16M7 7.5h10M7 16.5h10" opacity=".9" /></I>;
export const IcToc = (p: P) => <I {...p}><path d="M4.5 6.5h15M7.5 11h12M10.5 15.5h9M4.5 11h.5M4.5 15.5h.5M7.5 15.5h.5" /></I>;
export const IcGrip = (p: P) => <I {...p}><circle cx="9" cy="7" r="1" fill="currentColor" /><circle cx="15" cy="7" r="1" fill="currentColor" /><circle cx="9" cy="12" r="1" fill="currentColor" /><circle cx="15" cy="12" r="1" fill="currentColor" /><circle cx="9" cy="17" r="1" fill="currentColor" /><circle cx="15" cy="17" r="1" fill="currentColor" /></I>;
export const IcNumbers = (p: P) => <I {...p}><path d="M10 6.5h10M10 12h10M10 17.5h10M4.5 5l1.5-1v5M4 14.5c.3-.9 2.5-1.1 2.3.4-.1.8-2.3 2-2.3 3.1h2.5" /></I>;
export const IcCheckbox = (p: P) => <I {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 3 3 5-6" /></I>;
export const IcArrowUp = (p: P) => <I {...p}><path d="M12 19V5M6 11l6-6 6 6" /></I>;
export const IcArrowDown = (p: P) => <I {...p}><path d="M12 5v14M6 13l6 6 6-6" /></I>;
export const IcSpark = (p: P) => <I {...p}><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z" /><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></I>;
export const IcCloud = (p: P) => <I {...p}><path d="M7.5 18.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.6a4.5 4.5 0 0 0 .5 8.9z" /></I>;
export const IcUsers = (p: P) => <I {...p}><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.3c1.6.6 2.7 2.2 3 4.7" /></I>;
export const IcHistory = (p: P) => <I {...p}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" /><path d="M4.5 4.5V9H9" /><path d="M12 8v4.2l2.8 1.8" /></I>;
export const IcCalendar = (p: P) => <I {...p}><rect x="4" y="5.5" width="16" height="14" rx="2.2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></I>;
export const IcVideo = (p: P) => <I {...p}><rect x="3.5" y="7" width="12" height="10" rx="2" /><path d="m15.5 11 5-3v8l-5-3" /></I>;
export const IcRefresh = (p: P) => <I {...p}><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5" /></I>;
export const IcPlace = (p: P) => <I {...p}><path d="M12 20.5s-6-5.6-6-10.5a6 6 0 0 1 12 0c0 4.9-6 10.5-6 10.5z" /><circle cx="12" cy="10" r="2.2" /></I>;
export const IcExternal = (p: P) => <I {...p}><path d="M13.5 5.5h5v5M18.5 5.5 11 13M16 14v4a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 5 18v-8a1.5 1.5 0 0 1 1.5-1.5h4" /></I>;
/* notes + Markdown */
export const IcNotes = (p: P) => <I {...p}><rect x="5" y="3.8" width="14" height="16.4" rx="2.6" /><path d="M8.6 8.6h6.8M8.6 12h6.8M8.6 15.4h4" /></I>;
export const IcCompose = (p: P) => <I {...p}><path d="M11.5 4.8H7a2.5 2.5 0 0 0-2.5 2.5V17A2.5 2.5 0 0 0 7 19.5h9.7a2.5 2.5 0 0 0 2.5-2.5v-4.5" /><path d="M17.4 4.2a1.9 1.9 0 0 1 2.7 2.7l-6.9 6.9-3.4.8.8-3.4z" /></I>;
export const IcMarkdown = (p: P) => <I {...p}><rect x="2.8" y="5.8" width="18.4" height="12.4" rx="2.4" /><path d="M6.4 15V9l2.6 3 2.6-3v6M16.2 9v5.6M14 12.6l2.2 2.4 2.2-2.4" /></I>;
export const IcFileOpen = (p: P) => <I {...p}><path d="M13.5 3.8H7.3a2 2 0 0 0-2 2v12.4a2 2 0 0 0 2 2h9.4a2 2 0 0 0 2-2V9z" /><path d="M13.5 3.8V9h5.2M12 17.2v-5.4M9.6 14.2 12 11.8l2.4 2.4" /></I>;
export const IcSource = (p: P) => <I {...p}><path d="m9 7.5-4.5 4.5L9 16.5M15 7.5l4.5 4.5-4.5 4.5" /></I>;
export const IcSplitView = (p: P) => <I {...p}><rect x="3.5" y="5" width="17" height="14" rx="2.4" /><path d="M12 5v14" /></I>;
export const IcReader = (p: P) => <I {...p}><path d="M2.8 12s3.4-6.2 9.2-6.2 9.2 6.2 9.2 6.2-3.4 6.2-9.2 6.2S2.8 12 2.8 12z" /><circle cx="12" cy="12" r="2.6" /></I>;
export const IcBack = (p: P) => <I {...p}><path d="M14.5 6 8.5 12l6 6" /></I>;
export const IcCloudCheck = (p: P) => <I {...p}><path d="M7.4 18.2h9.8a3.9 3.9 0 0 0 .5-7.8 5.6 5.6 0 0 0-10.8 1.3 3.3 3.3 0 0 0 .5 6.5z" /><path d="m9.6 13.9 1.8 1.8 3.4-3.6" /></I>;
export const IcDevice = (p: P) => <I {...p}><rect x="6.5" y="3.5" width="11" height="17" rx="2.4" /><path d="M10.6 17.4h2.8" /></I>;
export const IcSyncing = (p: P) => <I {...p}><path d="M19 12a7 7 0 0 1-12.1 4.8M5 12a7 7 0 0 1 12.1-4.8" /><path d="M17.4 3.8v3.6h-3.6M6.6 20.2v-3.6h3.6" /></I>;
