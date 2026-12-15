import type { ChartNode, ChartRow, ChartState, NodeConnectorOverride } from '~/types/chart'

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export function createEmptyNode(
  title = '',
  subtitle = '',
  connectorAfter: NodeConnectorOverride = 'inherit',
  highlighted = false,
): ChartNode {
  return {
    id: createId('node'),
    image: null,
    title,
    subtitle,
    highlighted,
    connectorAfter,
  }
}

export function getNextParticipantName(rows: Pick<ChartRow, 'profileName'>[]): string {
  const existingNames = new Set(rows.map((row) => row.profileName.trim()))
  const baseName = '새 참여자'
  if (!existingNames.has(baseName)) {
    return baseName
  }

  let index = 2
  while (existingNames.has(`${baseName} ${index}`)) {
    index += 1
  }
  return `${baseName} ${index}`
}

export function createDefaultRow(profileName = '새 참여자'): ChartRow {
  return {
    id: createId('row'),
    profileName,
    profileImage: null,
    nodes: [
      createEmptyNode('', ''),
      createEmptyNode('', '', 'inherit', true),
    ],
    useUnifiedComment: false,
    unifiedComment: '',
    overlapNodes: 'inherit',
  }
}

export function createDefaultChartState(): ChartState {
  return {
    version: 1,
    header: {
      title: '우리는 어디를 건너\n하나가 되었는가',
      subtitle: '각자의 출발점에서 지금에 닿기까지',
      watermark: '',
    },
    style: {
      backgroundColor: '#FBF9F6',
      textColor: '#1C1917',
      mutedTextColor: '#57534E',
      connectorColor: '#A8A29E',
      highlightColor: '#C2410C',
      connectorStyle: 'solid',
      canvasWidth: 1600,
      overlapNodes: false,
      pinFirstNodeToProfile: false,
      alignOverlapRight: false,
    },
    rows: [
      {
        id: 'row-default-1',
        profileName: '새 참여자',
        profileImage: null,
        nodes: [
          {
            id: 'node-default-1',
            image: null,
            title: '',
            subtitle: '',
            highlighted: false,
            connectorAfter: 'inherit',
          },
          {
            id: 'node-default-2',
            image: null,
            title: '',
            subtitle: '',
            highlighted: true,
            connectorAfter: 'inherit',
          },
        ],
        useUnifiedComment: false,
        unifiedComment: '',
        overlapNodes: 'inherit',
      },
    ],
  }
}
