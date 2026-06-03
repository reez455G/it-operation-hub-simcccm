<script lang="ts">
  let {
    label,
    value,
    hint,
    tone = 'blue',
    icon
  }: {
    label: string;
    value: string;
    hint: string;
    tone?: string;
    icon: string;
  } = $props();
</script>

<article class="summary-card {tone}">
  <div class="summary-icon">{icon.slice(0, 2)}</div>
  <span>{label}</span>
  <strong>{value}</strong>
  <p>{hint}</p>
</article>

<style>
  .summary-card {
    border: 1px solid var(--ops-border);
    background: var(--ops-surface);
    border-radius: 16px;
    box-shadow: 0 1px 2px var(--ops-shadow);
    padding: 15px;
    min-height: 138px;
    animation: panelIn 0.42s ease both;
  }

  .summary-icon {
    width: 30px;
    height: 30px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    font-size: 10px;
    font-weight: 900;
    margin-bottom: 12px;
  }

  .blue .summary-icon { background: #eff6ff; color: #2563eb; }
  .green .summary-icon { background: #ecfdf3; color: #16a34a; }
  .orange .summary-icon { background: #fff7ed; color: #ea580c; }
  .red .summary-icon { background: #fef2f2; color: #dc2626; }

  span {
    color: var(--ops-secondary);
    font-size: 12px;
    font-weight: 700;
  }

  strong {
    display: block;
    margin-top: 6px;
    color: var(--ops-text);
    font-size: 28px;
    line-height: 1;
    letter-spacing: -0.04em;
  }

  p {
    margin: 4px 0 0;
    color: var(--ops-muted);
    font-size: 12px;
  }

  @keyframes panelIn {
    from { opacity: 0; transform: translateY(10px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .summary-card { animation: none; }
  }
</style>
