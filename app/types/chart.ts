export type ConnectorStyle = 'solid' | 'arrow' | 'none'

export type NodeConnectorOverride = 'inherit' | ConnectorStyle

export type RowOverlapOverride = 'inherit' | 'on' | 'off'

export interface ImageCropConfig {
  /** Resized data URL (<= 512px) or external/object URL */
  src: string
  /** Zoom scale (1.0 = cover fit, up to 3.0) */
  zoom: number
  /** Normalized X offset (-1.0 to 1.0) relative to available pan range */
  offsetX: number
  /** Normalized Y offset (-1.0 to 1.0) relative to available pan range */
  offsetY: number
}

export interface ChartNode {
  id: string
  image: ImageCropConfig | null
  title: string
  subtitle: string
  highlighted: boolean
  connectorAfter: NodeConnectorOverride
}

export interface ChartRow {
  id: string
  profileName: string
  profileImage: ImageCropConfig | null
  nodes: ChartNode[]
  useUnifiedComment: boolean
  unifiedComment: string
  overlapNodes?: RowOverlapOverride
}

export interface ChartHeaderConfig {
  title: string
  subtitle: string
  watermark: string
}

export interface ChartStyleConfig {
  backgroundColor: string
  textColor: string
  mutedTextColor: string
  connectorColor: string
  highlightColor: string
  connectorStyle: ConnectorStyle
  canvasWidth: number
  overlapNodes?: boolean
  pinFirstNodeToProfile?: boolean
  alignOverlapRight?: boolean
}

export interface ChartState {
  version: number
  header: ChartHeaderConfig
  style: ChartStyleConfig
  rows: ChartRow[]
}

export interface CropTarget {
  rowId: string
  nodeId: string | null // null means profile image
  label: string
  image: ImageCropConfig
}
