/** Public map composition without importing the discovery plugin and its transports. */
export {
  AgentProximityWidget,
  askNetworkScript,
  askNetworkStyles,
  ProximityAgentList,
  ProximityMap,
  proximityMapScript,
  proximityMapWidgetStyles,
} from "./widgets/proximity-map";
export { proximityMapSiteStyles } from "./templates/proximity-map-template";
export {
  proximityMapCopySchema,
  proximityMapDataSchema,
  type ProximityMapCopy,
  type ProximityMapData,
  type ProximityMapNode,
} from "./lib/proximity-map-schema";
export {
  mostCommonTag,
  proximityMaxDistance,
  proximityPoint,
  proximityReach,
} from "./lib/proximity-map";
