export {
  BUGDROP_CONSTANTS,
  type BreadcrumbEntry,
  type BugCategory,
  type BugDropClientConfig,
  type BugDropPosition,
  type BugDropReportPayload,
  type BugDropSubmitResult,
  type BugDropTheme,
  type BugSeverity,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type NetworkErrorEntry,
  type ReporterInfo,
  type ScreenshotContextEntry,
  type ScreenshotItem,
} from './types';

export {
  attachScreenshotContext,
  BUGDROP_DRAFT_TTL_MS,
  buildScreenshotContextMetadata,
  clearDraft,
  createDraftId,
  dehydrateScreenshots,
  hydrateDraftScreenshots,
  loadDraft,
  purgeStaleDrafts,
  resolveMaxScreenshots,
  saveDraft,
  type BugDropDraft,
  type BugDropDraftScreenshotRecord,
} from './draftStore';

export {
  BreadcrumbBuffer,
  collectEnvironmentInfo,
  ConsoleErrorBuffer,
  matchesExcludePath,
  NetworkErrorBuffer,
  redactUrl,
} from './diagnostics';
export {
  BugDropApiError,
  BugDropClient,
  extractValidationErrorFields,
  formatBugDropValidationError,
} from './client';
export {
  blobToDataUrl,
  canvasToBlob,
  captureDomScreenshot,
  captureScreenScreenshot,
  compressCanvasToScreenshot,
  cropScreenshot,
  dataUrlToScreenshot,
  fileToScreenshot,
  formatScreenCaptureError,
  loadImageFromSrc,
} from './screenshot';
export {
  flattenAnnotationsToScreenshot,
  normalizeRect,
  renderAnnotationsOnCanvas,
  type Annotation,
  type AnnotationTool,
  type ArrowShape,
  type BlurShape,
  type PenShape,
  type Point,
  type RectShape,
  type TextShape,
} from './annotations';
export { BUGDROP_SHADOW_CSS } from './styles';
