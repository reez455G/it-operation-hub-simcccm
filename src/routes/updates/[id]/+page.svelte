<script lang="ts">
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  let editOpen = $state(false);
  let deleteOpen = $state(false);

  $effect(() => {
    if (form?.message) editOpen = true;
  });

  const createdAt = $derived(
    new Intl.DateTimeFormat('en', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(data.update.createdAt))
  );
</script>

<svelte:head>
  <title>{data.update.title} · Update Log</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
</svelte:head>

<main class="detail-shell">
  <a class="back-link" href="/">← Back to overview</a>

  <article class="detail-card">
    <div class="detail-header">
      <div>
        <span class="eyebrow">Update Log</span>
        <h1>{data.update.title}</h1>
      </div>
      <div class="detail-actions">
        <span class="priority">{data.update.priority}</span>
        <button onclick={() => (editOpen = true)}>Edit</button>
        <button class="danger-action" onclick={() => (deleteOpen = true)}>Delete</button>
      </div>
    </div>

    <dl class="meta-grid">
      <div>
        <dt>Category</dt>
        <dd>{data.update.category}</dd>
      </div>
      <div>
        <dt>PIC</dt>
        <dd>{data.update.author}</dd>
      </div>
      <div>
        <dt>Created</dt>
        <dd>{createdAt}</dd>
      </div>
    </dl>

    <section class="log-section">
      <h2>Details</h2>
      <p>{data.update.details || 'No additional details provided.'}</p>
    </section>
  </article>
</main>

{#if editOpen}
  <div class="modal-backdrop" role="presentation" onclick={() => (editOpen = false)}>
    <div class="modal" role="dialog" aria-modal="true" aria-label="Edit update" tabindex="-1" onclick={(event) => event.stopPropagation()}>
      <div class="modal-header">
        <div>
          <strong>Edit Update</strong>
          <span>Update operational log details</span>
        </div>
        <button onclick={() => (editOpen = false)} aria-label="Close">×</button>
      </div>

      <form method="POST" action="?/updateUpdate" class="modal-form">
        {#if form?.message}
          <p class="form-error">{form.message}</p>
        {/if}

        <label>
          Title
          <input name="title" value={form?.title ?? data.update.title} required />
        </label>

        <label>
          Category
          <input name="category" value={form?.category ?? data.update.category} required />
        </label>

        <label>
          PIC
          <input name="author" value={form?.author ?? data.update.author} required />
        </label>

        <label>
          Priority
          <select name="priority">
            <option value="Low" selected={(form?.priority ?? data.update.priority) === 'Low'}>Low</option>
            <option value="Normal" selected={(form?.priority ?? data.update.priority) === 'Normal'}>Normal</option>
            <option value="High" selected={(form?.priority ?? data.update.priority) === 'High'}>High</option>
          </select>
        </label>

        <label>
          Details
          <textarea name="details" rows="5">{form?.details ?? data.update.details}</textarea>
        </label>

        <div class="form-actions">
          <button type="button" class="secondary-btn" onclick={() => (editOpen = false)}>Cancel</button>
          <button type="submit" class="primary-btn">Update</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if deleteOpen}
  <div class="modal-backdrop" role="presentation" onclick={() => (deleteOpen = false)}>
    <div class="modal confirm-modal" role="dialog" aria-modal="true" aria-label="Delete update" tabindex="-1" onclick={(event) => event.stopPropagation()}>
      <div class="modal-header">
        <div>
          <strong>Delete Update</strong>
          <span>This cannot be undone</span>
        </div>
        <button onclick={() => (deleteOpen = false)} aria-label="Close">×</button>
      </div>

      <p class="confirm-text">Are you sure you want to delete this operational update?</p>

      <form method="POST" action="?/deleteUpdate" class="modal-form">
        <div class="form-actions">
          <button type="button" class="secondary-btn" onclick={() => (deleteOpen = false)}>Cancel</button>
          <button type="submit" class="danger-btn">Delete</button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  :global(body) {
    background: #f8fafc;
  }

  .detail-shell {
    min-height: 100vh;
    padding: 42px;
    font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    color: #0f172a;
  }

  .back-link {
    color: #2563eb;
    text-decoration: none;
    font-size: 13px;
    font-weight: 800;
  }

  .detail-card {
    max-width: 860px;
    margin-top: 20px;
    background: white;
    border: 1px solid #e5e7eb;
    border-radius: 20px;
    padding: 24px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    animation: panelIn 0.35s ease both;
  }

  .detail-header {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    align-items: flex-start;
    padding-bottom: 20px;
    border-bottom: 1px solid #f1f5f9;
  }

  .eyebrow {
    color: #2563eb;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  h1 {
    margin: 8px 0 0;
    font-size: clamp(28px, 4vw, 44px);
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .detail-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .priority {
    border: 1px solid #bfdbfe;
    background: #eff6ff;
    color: #2563eb;
    border-radius: 999px;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 800;
  }

  .detail-actions button {
    border: 1px solid #e2e8f0;
    background: white;
    color: #1e293b;
    border-radius: 999px;
    padding: 7px 11px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .detail-actions button:hover {
    background: #f8fafc;
  }

  .detail-actions .danger-action {
    color: #dc2626;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin: 20px 0;
  }

  .meta-grid div {
    border: 1px solid #e5e7eb;
    border-radius: 14px;
    padding: 14px;
    background: #f8fafc;
  }

  dt {
    color: #64748b;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  dd {
    margin: 6px 0 0;
    font-size: 13px;
    font-weight: 800;
  }

  .log-section {
    border-top: 1px solid #f1f5f9;
    padding-top: 20px;
  }

  h2 {
    margin: 0 0 8px;
    font-size: 16px;
  }

  .log-section p {
    margin: 0;
    color: #475569;
    font-size: 14px;
    line-height: 1.7;
    white-space: pre-wrap;
  }

  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.5);
    display: grid;
    place-items: center;
    z-index: 50;
    animation: fadeIn 0.2s ease;
  }

  .modal {
    width: min(520px, calc(100vw - 32px));
    max-height: 90vh;
    overflow-y: auto;
    background: white;
    border-radius: 16px;
    box-shadow: 0 24px 70px rgba(15, 23, 42, 0.22);
    animation: panelIn 0.2s ease both;
  }

  .confirm-modal {
    max-width: 420px;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 16px;
    border-bottom: 1px solid #e2e8f0;
  }

  .modal-header strong,
  .modal-header span {
    display: block;
  }

  .modal-header strong {
    font-size: 15px;
  }

  .modal-header span {
    margin-top: 3px;
    color: #64748b;
    font-size: 12px;
  }

  .modal-header button {
    width: 28px;
    height: 28px;
    border: 0;
    background: transparent;
    color: #64748b;
    font-size: 24px;
    cursor: pointer;
  }

  .modal-form {
    display: grid;
    gap: 12px;
    padding: 16px;
  }

  .modal-form label {
    display: grid;
    gap: 5px;
    color: #475569;
    font-size: 12px;
    font-weight: 800;
  }

  .modal-form input,
  .modal-form select,
  .modal-form textarea {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 9px 10px;
    font: inherit;
    font-size: 13px;
  }

  .modal-form textarea {
    resize: vertical;
  }

  .form-error {
    margin: 0;
    border-radius: 10px;
    background: #fee2e2;
    color: #991b1b;
    padding: 10px;
    font-size: 13px;
  }

  .form-actions {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    background: white;
    border-top: 1px solid #f1f5f9;
  }

  .primary-btn,
  .secondary-btn,
  .danger-btn {
    border: 0;
    border-radius: 8px;
    padding: 9px 13px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .primary-btn {
    background: #2563eb;
    color: white;
  }

  .secondary-btn {
    background: #e2e8f0;
    color: #1e293b;
  }

  .danger-btn {
    background: #ef4444;
    color: white;
  }

  .confirm-text {
    margin: 0;
    padding: 16px 16px 0;
    color: #475569;
    font-size: 14px;
    line-height: 1.6;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes panelIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  @media (max-width: 720px) {
    .detail-shell {
      padding: 20px;
    }

    .meta-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
