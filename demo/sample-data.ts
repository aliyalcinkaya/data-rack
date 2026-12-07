/**
 * Synthetic sample data: a small e-commerce data stack. Every name, id and
 * error here is made up. Timestamps are relative to page load so the cards
 * always read "12m ago", "3h ago" and so on.
 */
import type { DataGraphData, DataGraphNode, NodeRunState } from '../src';

const MINUTE = 60_000;
const ago = (minutes: number) =>
  new Date(Date.now() - minutes * MINUTE).toISOString();

function run(
  health: NodeRunState['health'],
  lastRunMinutesAgo: number | null,
  issues: string[] = [],
  durationMs: number | null = 42_000,
): NodeRunState {
  return {
    health,
    issues,
    lastRunAt: lastRunMinutesAgo === null ? null : ago(lastRunMinutesAgo),
    lastRunStatus:
      lastRunMinutesAgo === null
        ? null
        : health === 'failing'
          ? 'failed'
          : 'completed',
    lastRunDurationMs: lastRunMinutesAgo === null ? null : durationMs,
  };
}

const base = {
  state: 'active',
  modelType: null,
  isLogicalView: false,
  appTypeId: null,
  triggerKind: 'scheduled',
  triggerAggregate: null,
  scheduleIntervalMinutes: null,
  assetGraphError: null,
  href: null,
  groupKey: null,
  groupLabel: null,
  groupHref: null,
} satisfies Partial<DataGraphNode>;

function node(
  fields: Partial<DataGraphNode> &
    Pick<DataGraphNode, 'id' | 'nodeType' | 'name' | 'run'>,
): DataGraphNode {
  return { ...base, ...fields };
}

const icon = (file: string) => `${import.meta.env.BASE_URL}icons/${file}`;

const nodes: DataGraphNode[] = [
  // ── Sources ───────────────────────────────────────────────────────────
  node({
    id: 'src-shopify',
    nodeType: 'source',
    name: 'Shopify store',
    appTypeId: 'shopify',
    platformLabel: 'Shopify',
    iconUrl: icon('shopify.svg'),
    scheduleIntervalMinutes: 60,
    run: run('healthy', 14),
    href: '#/sources/shopify',
  }),
  node({
    id: 'src-google-ads',
    nodeType: 'source',
    name: 'Google Ads – Main',
    appTypeId: 'google_ads',
    platformLabel: 'Google Ads',
    iconUrl: icon('google_ads.svg'),
    scheduleIntervalMinutes: 360,
    run: run('healthy', 95),
    href: '#/sources/google-ads',
  }),
  node({
    id: 'src-meta',
    nodeType: 'source',
    name: 'Meta Ads',
    appTypeId: 'meta_ads',
    platformLabel: 'Meta Ads',
    iconUrl: icon('meta.svg'),
    scheduleIntervalMinutes: 360,
    run: run('failing', 380, ['Access token expired — reconnect the account']),
    href: '#/sources/meta',
  }),
  node({
    id: 'src-ga4',
    nodeType: 'source',
    name: 'GA4 – web',
    appTypeId: 'google_analytics',
    platformLabel: 'Google Analytics 4',
    iconUrl: icon('googleanalytics.png'),
    scheduleIntervalMinutes: 1440,
    run: run('warning', 600, ['Last sync completed with warnings: 2 streams skipped']),
    href: '#/sources/ga4',
  }),
  node({
    id: 'src-stripe',
    nodeType: 'source',
    name: 'Stripe payments',
    appTypeId: 'stripe',
    platformLabel: 'Stripe',
    iconUrl: icon('stripe.svg'),
    scheduleIntervalMinutes: 60,
    run: run('healthy', 31),
    href: '#/sources/stripe',
  }),
  node({
    id: 'src-klaviyo',
    nodeType: 'source',
    name: 'Klaviyo',
    appTypeId: 'klaviyo',
    platformLabel: 'Klaviyo',
    iconUrl: icon('klaviyo.svg'),
    iconUrlDark: icon('klaviyo-dark.svg'),
    state: 'paused',
    scheduleIntervalMinutes: 1440,
    run: run('paused', 4320),
    href: '#/sources/klaviyo',
  }),

  // ── Models ────────────────────────────────────────────────────────────
  node({
    id: 'mdl-orders',
    nodeType: 'model',
    name: 'orders',
    modelType: 'sql',
    triggerKind: 'on_upstream',
    run: run('healthy', 12, [], 8_500),
    href: '#/models/orders',
  }),
  node({
    id: 'mdl-customers',
    nodeType: 'model',
    name: 'customers',
    modelType: 'sql',
    triggerKind: 'on_upstream',
    run: run('healthy', 12, [], 12_300),
    href: '#/models/customers',
  }),
  node({
    id: 'mdl-ad-spend',
    nodeType: 'model',
    name: 'ad_spend_daily',
    modelType: 'sql',
    triggerKind: 'on_upstream',
    triggerAggregate: 'all inputs',
    run: run('warning', 94, ['Input Meta Ads is failing — figures may be stale']),
    href: '#/models/ad-spend-daily',
  }),
  node({
    id: 'mdl-sessions',
    nodeType: 'model',
    name: 'web_sessions',
    modelType: 'sql',
    triggerKind: 'on_upstream',
    run: run('healthy', 598, [], 65_000),
    href: '#/models/web-sessions',
  }),
  node({
    id: 'mdl-revenue-view',
    nodeType: 'model',
    name: 'revenue_by_day (view)',
    modelType: 'sql',
    isLogicalView: true,
    triggerKind: 'view',
    run: run('healthy', null),
    href: '#/models/revenue-by-day',
  }),
  node({
    id: 'mdl-ltv',
    nodeType: 'model',
    name: 'customer_ltv',
    modelType: 'sql',
    triggerKind: 'on_upstream',
    run: run('unknown', null),
    href: '#/models/customer-ltv',
  }),

  // ── Vendo functions ───────────────────────────────────────────────────
  node({
    id: 'fn-identity',
    nodeType: 'identity',
    name: 'Identity resolution',
    triggerKind: 'on_upstream',
    run: run('healthy', 11, [], 23_000),
  }),
  node({
    id: 'fn-channels',
    nodeType: 'channel_grouping',
    name: 'Channel grouping',
    triggerKind: 'on_upstream',
    run: run('healthy', 93, [], 4_100),
  }),
  node({
    id: 'fn-attribution',
    nodeType: 'attribution',
    name: 'Attribution',
    triggerKind: 'on_upstream',
    run: run('failing', 90, ['Query exceeded 10 GB scan limit'], 120_000),
  }),

  // ── Destinations ──────────────────────────────────────────────────────
  // Three exports into one Mixpanel project collapse into one card.
  ...(['orders', 'customers', 'sessions'] as const).map((what, i) =>
    node({
      id: `exp-mixpanel-${what}`,
      nodeType: 'export',
      name: `Mixpanel · ${what}`,
      appTypeId: 'mixpanel',
      platformLabel: 'Mixpanel',
      iconUrl: icon('mixpanel.svg'),
      triggerKind: 'on_upstream',
      run:
        what === 'sessions'
          ? run('warning', 590, ['1 delivery failed'])
          : run('healthy', 10 + i),
      groupKey: 'mixpanel-prod',
      groupLabel: 'Mixpanel (prod)',
      groupHref: '#/destinations/mixpanel',
      href: `#/destinations/mixpanel/${what}`,
    }),
  ),
  node({
    id: 'exp-hubspot',
    nodeType: 'integration',
    name: 'HubSpot contacts',
    appTypeId: 'hubspot',
    platformLabel: 'HubSpot',
    iconUrl: icon('hubspot.svg'),
    iconUrlDark: icon('hubspot-dark.svg'),
    triggerKind: 'scheduled',
    scheduleIntervalMinutes: 1440,
    run: run('healthy', 300),
    href: '#/destinations/hubspot',
  }),
  node({
    id: 'exp-bigquery',
    nodeType: 'export',
    name: 'BigQuery warehouse',
    appTypeId: 'bigquery',
    platformLabel: 'BigQuery',
    iconUrl: icon('bigquery.svg'),
    triggerKind: 'on_upstream',
    run: run('healthy', 9),
    href: '#/destinations/bigquery',
  }),
];

const edges: Array<[string, string]> = [
  ['src-shopify', 'mdl-orders'],
  ['src-shopify', 'mdl-customers'],
  ['src-stripe', 'mdl-orders'],
  ['src-klaviyo', 'mdl-customers'],
  ['src-google-ads', 'mdl-ad-spend'],
  ['src-meta', 'mdl-ad-spend'],
  ['src-ga4', 'mdl-sessions'],
  ['mdl-orders', 'mdl-revenue-view'],
  ['mdl-orders', 'mdl-ltv'],
  ['mdl-customers', 'mdl-ltv'],
  ['mdl-customers', 'fn-identity'],
  ['mdl-sessions', 'fn-identity'],
  ['mdl-sessions', 'fn-channels'],
  ['fn-channels', 'fn-attribution'],
  ['fn-identity', 'fn-attribution'],
  ['mdl-ad-spend', 'fn-attribution'],
  ['mdl-orders', 'exp-mixpanel-orders'],
  ['mdl-customers', 'exp-mixpanel-customers'],
  ['mdl-sessions', 'exp-mixpanel-sessions'],
  ['fn-identity', 'exp-hubspot'],
  ['mdl-ltv', 'exp-hubspot'],
  ['mdl-revenue-view', 'exp-bigquery'],
  ['fn-attribution', 'exp-bigquery'],
];

export const sampleData: DataGraphData = {
  nodes,
  edges: edges.map(([source, target]) => ({ source, target })),
};
