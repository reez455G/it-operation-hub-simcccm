<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    subtitle,
    badge,
    children
  }: {
    title: string;
    subtitle?: string;
    badge?: string;
    children: Snippet;
  } = $props();
</script>

<article class="panel">
  <div class="panel-header">
    <div>
      <h2>{title}</h2>
      {#if subtitle}<p>{subtitle}</p>{/if}
    </div>
    {#if badge}<span class="badge muted">{badge}</span>{/if}
  </div>
  {@render children()}
</article>

<style>
  .panel {
    border: 1px solid var(--ops-border);
    background: var(--ops-surface);
    border-radius: 16px;
    box-shadow: 0 1px 2px var(--ops-shadow);
    padding: 14px;
    min-width: 0;
    animation: panelIn 0.46s ease both;
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 14px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 16px;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    color: var(--ops-secondary);
    font-size: 13px;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 4px 9px;
    font-size: 12px;
    font-weight: 700;
    width: fit-content;
  }

  .badge.muted {
    border: 1px solid var(--ops-border);
    background: var(--ops-surface-muted);
    color: var(--ops-secondary);
  }

  @keyframes panelIn {
    from { opacity: 0; transform: translateY(10px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .panel { animation: none; }
  }
</style>
