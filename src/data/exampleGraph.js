export const exampleGraph = {
  zones: [
    {
      id: 'corp',
      label: 'Corporate network',
      labelPosition: 'top',
      nodeShape: 'circle',
      nodes: [
        { id: 'workstation-01', label: 'Finance laptop', os: 'windows', status: 'critical', tags: ['radar', 'entry-point'], decorators: [{ type: 'shield', label: 'Endpoint protection', action: 'Inspect protection' }] },
        { id: 'workstation-02', label: 'Developer laptop', os: 'macos', status: 'normal' },
        {
          id: 'linux-jumpbox',
          label: 'Linux jump box',
          os: 'linux',
          status: 'warning',
          decorators: [
            { type: 'shell', label: 'Shell access', action: 'Open shell' },
            { type: 'shield', label: 'Host protection', action: 'Inspect protection' }
          ]
        },
        { id: 'domain-user', label: 'Domain user', type: 'user', status: 'warning' },
        { id: 'vpn-gateway', label: 'VPN gateway', type: 'network-gateway', status: 'normal' },
        { id: 'admin-user', label: 'Domain admin', type: 'user', status: 'critical', tags: ['spotlight', 'privileged'], decorators: [{ type: 'star', label: 'Privileged account', action: 'Pivot to admin' }] }
      ]
    },
    {
      id: 'dmz',
      label: 'DMZ',
      labelPosition: 'bottom',
      nodeShape: 'circle',
      nodes: [
        { id: 'public-web', label: 'Public web server', os: 'linux', status: 'critical' },
        { id: 'load-balancer', label: 'Load balancer', type: 'load-balancer', status: 'normal' },
        { id: 'tomcat-service', label: 'Tomcat service', type: 'tomcat', status: 'warning' },
        { id: 'ldap-service', label: 'LDAP directory', type: 'ldap', status: 'normal' },
        { id: 'mail-service', label: 'Mail service', type: 'mail', status: 'warning' }
      ]
    },
    {
      id: 'data',
      label: 'Data center',
      labelPosition: 'top',
      nodeShape: 'diamond',
      nodes: [
        { id: 'app-server', label: 'Application server', os: 'linux', status: 'warning' },
        {
          id: 'customer-db',
          label: 'Customer database',
          type: 'database',
          status: 'critical',
          tags: ['watch', 'sensitive'],
          decorators: [
            { type: 'lock', label: 'Sensitive data', action: 'Review access' },
            { type: 'key', label: 'Credential access', action: 'Review credentials' },
            { type: 'alert', label: 'High-value target', action: 'Review exposure' }
          ]
        },
        { id: 'backup-store', label: 'Backup storage', type: 'storage', status: 'normal' },
        { id: 'sap', label: 'SAP service', type: 'sap', status: 'normal' }
      ]
    },
    {
      id: 'cloud',
      label: 'AWS production',
      labelPosition: 'bottom',
      nodeShape: 'circle',
      nodes: [
        { id: 'iam-role', label: 'IAM role', type: 'iam-user', status: 'critical' },
        { id: 'ec2', label: 'EC2 compute', os: 'linux', status: 'normal' },
        {
          id: 's3',
          label: 'S3 bucket',
          type: 's3-bucket',
          status: 'warning',
          decorators: [
            { type: 'lock', label: 'Sensitive bucket', action: 'Review access' },
            { type: 'key', label: 'Bucket credentials', action: 'Review credentials' },
            { type: 'shield', label: 'Bucket protection', action: 'Inspect protection' },
            { type: 'alert', label: 'Public exposure', action: 'Review exposure' },
            { type: 'star', label: 'Priority asset', action: 'Prioritize remediation' }
          ]
        }

      ]
    },
    {
      id: 'large-honeycomb',
      label: 'Large honeycomb test',
      labelPosition: 'top',
      nodeShape: 'circle',
      nodes: [
        { id: 'honeycomb-01', label: 'Honeycomb asset 01', os: 'linux', status: 'normal' },
        { id: 'honeycomb-02', label: 'Honeycomb asset 02', os: 'windows', status: 'warning' },
        { id: 'honeycomb-03', label: 'Honeycomb asset 03', os: 'macos', status: 'normal' },
        { id: 'honeycomb-04', label: 'Honeycomb asset 04', type: 'database', status: 'critical' },
        { id: 'honeycomb-05', label: 'Honeycomb asset 05', type: 'storage', status: 'normal' },
        { id: 'honeycomb-06', label: 'Honeycomb asset 06', type: 's3-bucket', status: 'warning' },
        { id: 'honeycomb-07', label: 'Honeycomb asset 07', type: 'network-gateway', status: 'normal' },
        { id: 'honeycomb-08', label: 'Honeycomb asset 08', type: 'load-balancer', status: 'critical' },
        { id: 'honeycomb-09', label: 'Honeycomb asset 09', type: 'tomcat', status: 'warning' },
        { id: 'honeycomb-10', label: 'Honeycomb asset 10', type: 'ldap', status: 'normal' },
        { id: 'honeycomb-11', label: 'Honeycomb asset 11', type: 'mail', status: 'warning' },
        { id: 'honeycomb-12', label: 'Honeycomb asset 12', type: 'sap', status: 'critical' },
        { id: 'honeycomb-13', label: 'Honeycomb asset 13', type: 'iam-user', status: 'normal' },
        { id: 'honeycomb-14', label: 'Honeycomb asset 14', type: 'user', status: 'warning' },
        { id: 'honeycomb-15', label: 'Honeycomb asset 15', type: 'cloud', status: 'normal' },
        { id: 'honeycomb-16', label: 'Honeycomb asset 16', os: 'linux', status: 'critical' },
        { id: 'honeycomb-17', label: 'Honeycomb asset 17', os: 'windows', status: 'normal' },
        { id: 'honeycomb-18', label: 'Honeycomb asset 18', os: 'macos', status: 'warning' },
        { id: 'honeycomb-19', label: 'Honeycomb asset 19', type: 'database', status: 'normal' },
        { id: 'honeycomb-20', label: 'Honeycomb asset 20', type: 'storage', status: 'critical' },
        { id: 'honeycomb-21', label: 'Honeycomb asset 21', type: 's3-bucket', status: 'warning' },
        { id: 'honeycomb-22', label: 'Honeycomb asset 22', type: 'network-gateway', status: 'normal' },
        { id: 'honeycomb-23', label: 'Honeycomb asset 23', type: 'load-balancer', status: 'warning' },
        { id: 'honeycomb-24', label: 'Honeycomb asset 24', type: 'tomcat', status: 'critical' },
        { id: 'honeycomb-25', label: 'Honeycomb asset 25', type: 'ldap', status: 'normal' },
        { id: 'honeycomb-26', label: 'Honeycomb asset 26', type: 'mail', status: 'warning' },
        { id: 'honeycomb-27', label: 'Honeycomb asset 27', type: 'sap', status: 'normal' },
        { id: 'honeycomb-28', label: 'Honeycomb asset 28', type: 'iam-user', status: 'critical' },
        { id: 'honeycomb-29', label: 'Honeycomb asset 29', type: 'user', status: 'warning' },
        { id: 'honeycomb-30', label: 'Honeycomb asset 30', type: 'cloud', status: 'normal' },
        { id: 'honeycomb-31', label: 'Honeycomb asset 31', os: 'linux', status: 'warning' },
        { id: 'honeycomb-32', label: 'Honeycomb asset 32', os: 'windows', status: 'normal' },
        { id: 'honeycomb-33', label: 'Honeycomb asset 33', os: 'macos', status: 'critical' },
        { id: 'honeycomb-34', label: 'Honeycomb asset 34', type: 'database', status: 'normal' }
      ]
    }
  ],
  edges: [
    { source: 'public-web', target: 'tomcat-service', status: 'critical', type: 'traffic' },
    { source: 'tomcat-service', target: 'app-server', status: 'critical', type: 'attack' },
    { source: 'workstation-01', target: 'domain-user', status: 'critical', type: 'authentication' },
    { source: 'domain-user', target: 'vpn-gateway', status: 'critical', type: 'traffic' },
    { source: 'vpn-gateway', target: 'admin-user', status: 'critical', type: 'authentication' },
    { source: 'admin-user', target: 'app-server', status: 'critical', type: 'lateral' },
    { source: 'app-server', target: 'customer-db', status: 'critical', type: 'data' },
    { source: 'customer-db', target: 'backup-store', status: 'warning', type: 'data' },
    { source: 'customer-db', target: 'iam-role', status: 'critical', type: 'authentication' },
    { source: 'iam-role', target: 'ec2', status: 'critical', type: 'direct' },
    { source: 'ec2', target: 's3', status: 'warning', type: 'data' }
  ]
}

const dynamicNodeTypes = [
  { type: 'database', label: 'Database' },
  { type: 'storage', label: 'Storage' },
  { type: 'network-gateway', label: 'Gateway' },
  { type: 'load-balancer', label: 'Load balancer' },
  { type: 'tomcat', label: 'Tomcat service' },
  { type: 'ldap', label: 'LDAP directory' },
  { type: 'mail', label: 'Mail service' },
  { type: 'sap', label: 'SAP service' },
  { type: 'iam-user', label: 'IAM role' },
  { type: 'user', label: 'User' },
  { os: 'linux', label: 'Linux host' },
  { os: 'windows', label: 'Windows host' },
  { os: 'macos', label: 'macOS host' }
]
const dynamicStatuses = ['normal', 'warning', 'critical']
const dynamicEdgeTypes = ['direct', 'attack', 'authentication', 'data', 'traffic', 'lateral']
const dynamicNodeLifetime = { min: 3000, max: 10000 }
const dynamicEdgeLifetime = { min: 3000, max: 7000 }
const dynamicZoneProbability = 0.08
let dynamicNodeSequence = 0
let dynamicZoneSequence = 0

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function randomLifetime({ min, max }) {
  return min + Math.random() * (max - min)
}

function allNodes(graph) {
  return graph.zones.flatMap((zone) => zone.nodes)
}

export function addRandomGraphActivity(graph) {
  const zone = Math.random() < dynamicZoneProbability
    ? (() => {
      const dynamicZone = {
        id: `dynamic-zone-${++dynamicZoneSequence}`,
        label: `Observed segment ${dynamicZoneSequence}`,
        labelPosition: randomItem(['top', 'bottom']),
        nodeShape: randomItem(['circle', 'diamond']),
        nodes: [],
        dynamic: true
      }
      graph.zones.push(dynamicZone)
      return dynamicZone
    })()
    : randomItem(graph.zones)
  const template = randomItem(dynamicNodeTypes)
  const node = {
    id: `dynamic-asset-${++dynamicNodeSequence}`,
    label: template.label,
    status: randomItem(dynamicStatuses),
    dynamic: true,
    expiresAt: Date.now() + randomLifetime(dynamicNodeLifetime),
    ...template
  }
  zone.nodes.push(node)

  const otherNode = randomItem(allNodes(graph).filter(({ id }) => id !== node.id))
  const sourceFirst = Math.random() < 0.5
  graph.edges.push({
    source: sourceFirst ? node.id : otherNode.id,
    target: sourceFirst ? otherNode.id : node.id,
    status: randomItem(dynamicStatuses),
    type: randomItem(dynamicEdgeTypes),
    dynamic: true,
    expiresAt: Date.now() + randomLifetime(dynamicEdgeLifetime)
  })
}

export function removeExpiredGraphActivity(graph, now = Date.now()) {
  const expiredNodeIds = new Set(
    allNodes(graph)
      .filter((node) => node.dynamic && node.expiresAt <= now)
      .map(({ id }) => id)
  )

  if (expiredNodeIds.size) {
    graph.zones.forEach((zone) => {
      zone.nodes = zone.nodes.filter(({ id }) => !expiredNodeIds.has(id))
    })
  }

  graph.zones = graph.zones.filter(({ dynamic, nodes }) => !dynamic || nodes.length)
  graph.edges = graph.edges.filter(({ source, target, dynamic, expiresAt }) => (
    !expiredNodeIds.has(source) &&
    !expiredNodeIds.has(target) &&
    (!dynamic || expiresAt > now)
  ))
}
