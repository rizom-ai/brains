// Types for CSS imports are defined in types.d.ts
/// <reference types="./types.d.ts" />

import ownCSS from "./theme.css" with { type: "text" };
import stageCSS from "./paperstage-stage.css" with { type: "text" };

/** The rizom stage, which a paperstage on any site can name (`stage: rizom`). */
export const paperstageStageCSS: string = stageCSS;

const themeCSSOnly: string = `${ownCSS}\n${paperstageStageCSS}`;

export default themeCSSOnly;
export { themeCSSOnly };
