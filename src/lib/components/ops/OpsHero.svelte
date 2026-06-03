<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    kicker,
    title,
    description,
    syncText = 'Last sync pending',
    actionLabel,
    children
  }: {
    kicker: string;
    title: string;
    description: string;
    syncText?: string;
    actionLabel?: string;
    children?: Snippet;
  } = $props();
</script>

<section class="hero overview-card">
  <div>
    <div class="overview-kicker">
      <span class="status-dot"></span>
      {kicker}
    </div>
    <h1>{title}</h1>
    <p>{description}</p>
  </div>
  <div class="overview-actions">
    <span>{syncText}</span>
    {#if children}
      {@render children()}
    {:else if actionLabel}
      <button class="primary-btn" type="button">{actionLabel}</button>
    {/if}
  </div>
</section>

<style>
  .overview-card {
    border: 1px solid var(--ops-border);
    background: var(--ops-surface);
    border-radius: 18px;
    padding: 18px;
    box-shadow: 0 1px 2px var(--ops-shadow);
    animation: panelIn 0.38s ease both;
  }

  .hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 24px;
    margin-bottom: 18px;
  }

  .overview-kicker {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ops-secondary);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.02em;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #22c55e;
    box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.16);
  }

  h1 {
    margin: 8px 0 6px;
    font-size: clamp(26px, 2.8vw, 36px);
    letter-spacing: -0.045em;
    line-height: 1;
  }

  p {
    margin: 0;
    max-width: 680px;
    color: var(--ops-secondary);
    font-size: 13px;
    line-height: 1.6;
  }

  .overview-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--ops-muted);
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }

  .primary-btn {
    border: 0;
    border-radius: 12px;
    background: #2563eb;
    color: white;
    padding: 10px 14px;
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;
    box-shadow: 0 8px 18px rgba(37, 99, 235, 0.18);
  }

  @keyframes panelIn {
    from { opacity: 0; transform: translateY(10px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .overview-card { animation: none; }
  }

  @media (max-width: 820px) {
    .hero {
      align-items: flex-start;
      flex-direction: column;
    }

    .overview-actions {
      width: 100%;
      justify-content: space-between;
    }
  }
</style>
