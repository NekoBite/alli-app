// iOS and Android draw the stage with Skia directly. The web build uses TreeStage.web.tsx, which loads
// CanvasKit first.
export { TreeStage, type TreeStageProps } from './TreeStageCanvas';
