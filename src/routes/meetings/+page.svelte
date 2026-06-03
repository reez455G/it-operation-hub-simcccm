<script lang="ts">
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  let sortBy = $state<'scheduled' | 'created'>('scheduled');
  let filterStatus = $state<'all' | 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed'>('all');
  let editingMeeting = $state<typeof data.meetings[0] | null>(null);
  let deletingId = $state<number | null>(null);

  const meetings = $derived.by(() => {
    let filtered = data.meetings;

    if (filterStatus !== 'all') {
      filtered = filtered.filter((m) => m.status === filterStatus);
    }

    if (sortBy === 'scheduled') {
      return filtered.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
    } else {
      return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
  });

  const statusColor = {
    scheduled: 'blue',
    'in progress': 'amber',
    passed: 'green',
    failed: 'red',
    postponed: 'gray'
  } as Record<string, string>;

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString('id', {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDatetimeLocal(date: string): string {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function handleDelete(id: number) {
    deletingId = id;
  }

  function closeEdit() {
    editingMeeting = null;
  }
</script>

<svelte:head>
  <title>Meetings / UAT - IT Operations Hub</title>
</svelte:head>

<div class="meetings-container">
  <div class="header">
    <div>
      <a class="back-link" href="/">← Back to overview</a>
      <h1>Meetings & UAT</h1>
    </div>
  </div>

  <div class="filters">
    <div class="filter-group">
      <label>
        Filter
        <select bind:value={filterStatus}>
          <option value="all">All statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="in progress">In Progress</option>
          <option value="passed">Passed</option>
          <option value="failed">Failed</option>
          <option value="postponed">Postponed</option>
        </select>
      </label>
    </div>

    <div class="filter-group">
      <label>
        Sort
        <select bind:value={sortBy}>
          <option value="scheduled">Scheduled (upcoming first)</option>
          <option value="created">Created (newest first)</option>
        </select>
      </label>
    </div>

    <div class="count-info">
      {meetings.length} meeting{meetings.length !== 1 ? 's' : ''}
    </div>
  </div>

  {#if meetings.length > 0}
    <div class="table-wrapper">
      <table class="meetings-table">
        <thead>
          <tr>
            <th class="col-title">Title</th>
            <th class="col-pic">PIC</th>
            <th class="col-scheduled">Scheduled</th>
            <th class="col-status">Status</th>
            <th class="col-attendees">Attendees</th>
            <th class="col-notes">Notes</th>
            <th class="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {#each meetings as meeting (meeting.id)}
            <tr>
              <td class="col-title">{meeting.title}</td>
              <td class="col-pic">{meeting.pic}</td>
              <td class="col-scheduled">{formatDate(meeting.scheduled_at)}</td>
              <td class="col-status">
                <span class="status-badge {statusColor[meeting.status]}">
                  {meeting.status}
                </span>
              </td>
              <td class="col-attendees">
                {#if meeting.attendees}
                  <span title={meeting.attendees}>{meeting.attendees}</span>
                {:else}
                  <span class="placeholder">-</span>
                {/if}
              </td>
              <td class="col-notes">
                {#if meeting.notes}
                  <span title={meeting.notes}>{meeting.notes}</span>
                {:else}
                  <span class="placeholder">-</span>
                {/if}
              </td>
              <td class="col-actions">
                <div class="action-buttons">
                  <button class="action-btn edit" onclick={() => (editingMeeting = meeting)} title="Edit meeting">✎</button>
                  <button class="action-btn delete" onclick={() => handleDelete(meeting.id)} title="Delete meeting">✕</button>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="empty-state">
      <strong>No meetings found</strong>
      <p>No meetings match the selected filters.</p>
    </div>
  {/if}
</div>

{#if editingMeeting}
  <div class="modal-backdrop" role="presentation" onclick={() => closeEdit()}>
    <div class="modal" role="dialog" aria-modal="true" aria-label="Edit meeting" tabindex="-1" onclick={(event) => event.stopPropagation()}>
      <div class="modal-header">
        <div>
          <strong>Edit Meeting</strong>
          <span>Update meeting details</span>
        </div>
        <button onclick={() => closeEdit()} aria-label="Close">×</button>
      </div>

      <form method="POST" action="?/updateMeeting" class="modal-form" onsubmit={() => (editingMeeting = null)}>
        <input type="hidden" name="id" value={editingMeeting.id} />
        
        <label>
          Title
          <input name="title" value={editingMeeting.title} required />
        </label>

        <label>
          Scheduled Date & Time
          <input name="scheduled_at" type="datetime-local" value={formatDatetimeLocal(editingMeeting.scheduled_at)} required />
        </label>

        <label>
          Person In Charge
          <input name="pic" value={editingMeeting.pic} />
        </label>

        <label>
          Status
          <select name="status" value={editingMeeting.status}>
            <option value="scheduled">Scheduled</option>
            <option value="in progress">In Progress</option>
            <option value="passed">Passed</option>
            <option value="failed">Failed</option>
            <option value="postponed">Postponed</option>
          </select>
        </label>

        <label>
          Attendees
          <input name="attendees" value={editingMeeting.attendees ?? ''} placeholder="e.g. Adit, Bima, QA Team" />
        </label>

        <label>
          Notes
          <textarea name="notes" rows="3" placeholder="Meeting details...">{editingMeeting.notes ?? ''}</textarea>
        </label>

        <div class="form-actions">
          <button type="button" class="secondary-btn" onclick={() => closeEdit()}>Cancel</button>
          <button type="submit" class="primary-btn">Update meeting</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if deletingId}
  <div class="modal-backdrop" role="presentation" onclick={() => (deletingId = null)}>
    <div class="modal confirm-modal" role="dialog" aria-modal="true" aria-label="Confirm delete" tabindex="-1" onclick={(event) => event.stopPropagation()}>
      <div class="modal-header">
        <div>
          <strong>Delete Meeting</strong>
        </div>
        <button onclick={() => (deletingId = null)}>×</button>
      </div>

      <p class="confirm-text">Are you sure you want to delete this meeting? This action cannot be undone.</p>

      <form method="POST" action="?/deleteMeeting" class="modal-form">
        <input type="hidden" name="id" value={deletingId} />
        <div class="form-actions">
          <button type="button" class="secondary-btn" onclick={() => (deletingId = null)}>Cancel</button>
          <button type="submit" class="danger-btn">Delete</button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .meetings-container {
    width: 100%;
    max-width: 1400px;
    margin: 0 auto;
    padding: 24px;
  }

  .header {
    margin-bottom: 20px;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #2563eb;
    text-decoration: none;
    font-size: 12px;
    font-weight: 600;
    margin-bottom: 10px;
  }

  .back-link:hover {
    text-decoration: underline;
  }

  h1 {
    margin: 6px 0;
    font-size: 28px;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  .filters {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    align-items: flex-end;
  }

  .filter-group {
    flex: 1;
    min-width: 180px;
  }

  .filter-group label {
    display: grid;
    gap: 4px;
    color: #64748b;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .filter-group select {
    padding: 7px 9px;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    background: white;
    color: #1e293b;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .count-info {
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  .table-wrapper {
    overflow-x: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: white;
  }

  .meetings-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  .meetings-table thead {
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }

  .meetings-table th {
    padding: 10px;
    text-align: left;
    font-weight: 700;
    color: #475569;
    white-space: nowrap;
  }

  .meetings-table td {
    padding: 10px;
    border-bottom: 1px solid #f1f5f9;
    color: #1e293b;
    word-break: break-word;
  }

  .meetings-table tbody tr:hover {
    background: #f8fafc;
  }

  .meetings-table tbody tr:last-child td {
    border-bottom: 0;
  }

  .col-title {
    width: 20%;
    font-weight: 600;
  }

  .col-pic {
    width: 12%;
    font-weight: 500;
  }

  .col-scheduled {
    width: 16%;
    font-size: 12px;
  }

  .col-status {
    width: 12%;
  }

  .col-attendees {
    width: 15%;
    font-size: 12px;
  }

  .col-notes {
    width: 15%;
    font-size: 12px;
  }

  .col-actions {
    width: 10%;
    text-align: center;
  }

  .status-badge {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    padding: 3px 7px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .status-badge.blue {
    background: #dbeafe;
    color: #1e40af;
  }

  .status-badge.amber {
    background: #fef3c7;
    color: #92400e;
  }

  .status-badge.green {
    background: #dcfce7;
    color: #166534;
  }

  .status-badge.red {
    background: #fee2e2;
    color: #991b1b;
  }

  .status-badge.gray {
    background: #f1f5f9;
    color: #475569;
  }

  .placeholder {
    color: #cbd5e1;
  }

  .action-buttons {
    display: flex;
    gap: 6px;
    justify-content: center;
  }

  .action-btn {
    width: 28px;
    height: 28px;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    background: white;
    color: #1e293b;
    font-size: 13px;
    cursor: pointer;
    transition: all 0.16s ease;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .action-btn:hover {
    border-color: #cbd5e1;
    background: #f1f5f9;
  }

  .action-btn.delete:hover {
    border-color: #fca5a5;
    background: #fee2e2;
    color: #991b1b;
  }

  .empty-state {
    text-align: center;
    padding: 60px 20px;
  }

  .empty-state strong {
    display: block;
    margin-bottom: 8px;
    font-size: 15px;
    color: #1e293b;
  }

  .empty-state p {
    margin: 0;
    color: #64748b;
    font-size: 13px;
  }

  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.5);
    display: grid;
    place-items: center;
    z-index: 9998;
    animation: fadeIn 0.2s ease;
  }

  .modal {
    background: white;
    border-radius: 12px;
    max-width: 500px;
    width: 90vw;
    max-height: 90vh;
    overflow-y: auto;
    animation: panelIn 0.2s ease;
  }

  .confirm-modal {
    max-width: 400px;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 16px;
    border-bottom: 1px solid #e2e8f0;
    gap: 12px;
  }

  .modal-header strong {
    display: block;
    font-size: 15px;
    margin-bottom: 4px;
  }

  .modal-header span {
    font-size: 12px;
    color: #64748b;
  }

  .modal-header button {
    background: none;
    border: none;
    font-size: 24px;
    color: #64748b;
    cursor: pointer;
    padding: 0;
    width: 28px;
    height: 28px;
    display: grid;
    place-items: center;
  }

  .modal-form {
    padding: 16px;
    display: grid;
    gap: 12px;
  }

  .modal-form label {
    display: grid;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: #475569;
  }

  .modal-form input,
  .modal-form select,
  .modal-form textarea {
    padding: 8px 10px;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    font-size: 13px;
    font-family: inherit;
    background: white;
  }

  .modal-form textarea {
    resize: vertical;
  }

  .form-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    padding-top: 8px;
    border-top: 1px solid #f1f5f9;
  }

  .primary-btn,
  .secondary-btn,
  .danger-btn {
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: all 0.16s ease;
  }

  .primary-btn {
    background: #2563eb;
    color: white;
  }

  .primary-btn:hover {
    background: #1d4ed8;
  }

  .secondary-btn {
    background: #e2e8f0;
    color: #1e293b;
  }

  .secondary-btn:hover {
    background: #cbd5e1;
  }

  .danger-btn {
    background: #ef4444;
    color: white;
  }

  .danger-btn:hover {
    background: #dc2626;
  }

  .confirm-text {
    padding: 16px;
    color: #475569;
    font-size: 13px;
    line-height: 1.5;
    margin: 0;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes panelIn {
    from {
      transform: scale(0.95);
      opacity: 0;
    }
    to {
      transform: scale(1);
      opacity: 1;
    }
  }

  @media (max-width: 768px) {
    .meetings-container {
      padding: 16px;
    }

    .col-attendees,
    .col-notes {
      display: none;
    }

    .col-title {
      width: 30%;
    }

    .col-pic {
      width: 20%;
    }

    .col-scheduled {
      width: 20%;
    }
  }
</style>
