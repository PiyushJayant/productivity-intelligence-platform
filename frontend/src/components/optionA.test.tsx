// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { GoalSummary, WorkflowRun } from '../lib/types';
import type { ConsoleController } from '../state/useConsoleState';
import { MemoryPanel } from './MemoryPanel';
import { PrivacyPanel } from './PrivacyPanel';
import { SearchPanel } from './SearchPanel';
import { TeamPanel } from './TeamPanel';
import { WatchPanel } from './WatchPanel';
import { WorkflowPanel } from './WorkflowPanel';

const SUBJECT_ID = '11111111-1111-4111-8111-111111111111';
const TENANT_ID = '22222222-2222-4222-8222-222222222222';
const GOAL_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const RUN_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const INV_ID = '77777777-7777-4777-8777-777777777777';
const REQ_ID = '66666666-6666-4666-8666-666666666666';

type ApiArgs = [
  path: string,
  body?: unknown,
  keyed?: boolean,
  verify?: (result: unknown) => boolean,
  status?: number,
  options?: { method?: string; handle403?: (detail: unknown) => string | undefined },
];

function mockApi(fn: (...args: ApiArgs) => Promise<unknown>) {
  const spy = vi.fn<(...args: ApiArgs) => Promise<unknown>>(fn);
  return { spy, api: spy as unknown as ConsoleController['api'] };
}

function makeGoal(overrides: Partial<GoalSummary> = {}): GoalSummary {
  return {
    goal_id: GOAL_ID,
    run_id: null,
    version: 1,
    outcome: 'Ship quarterly milestone',
    state: 'active',
    deadline: '2030-01-10T12:00:00Z',
    done_count: 1,
    total: 3,
    blocker: null,
    checks_left: 90,
    ...overrides,
  };
}

function makeCtrl(overrides: Partial<ConsoleController> = {}): ConsoleController {
  return {
    trustedOrigin: true,
    accountRef: {
      current: {
        subject_id: SUBJECT_ID,
        tenant_id: TENANT_ID,
        role: 'member',
        id_token: 'tok',
        refresh_token: 'ref',
        expires_in: 3600,
        until: Date.now() + 3600_000,
      },
    },
    chatIdRef: { current: null },
    busyRef: { current: false },
    bookingsRef: { current: [] },
    focusAfterActionRef: { current: null },
    signedIn: true,
    busy: false,
    goals: [makeGoal()],
    selected: GOAL_ID,
    setSelected: vi.fn(),
    filter: 'all',
    applyFilter: vi.fn(),
    approvals: [],
    bookings: [],
    inboxCleared: false,
    updatedLabel: 'Updated 2:00 PM',
    reply: '',
    setReply: vi.fn(),
    chatHistory: [],
    appendChatTurn: vi.fn(),
    noticeText: '',
    noticeError: false,
    createAlert: '',
    setCreateAlert: vi.fn(),
    deadlineZone: 'UTC',
    setDeadlineZone: vi.fn(),
    confirmState: { title: '', description: '', label: '', alert: '' },
    reviews: new Map(),
    setReview: vi.fn(),
    deleteReview: vi.fn(),
    clearCompletedReviews: vi.fn(),
    plans: new Map(),
    setPlan: vi.fn(),
    deletePlan: vi.fn(),
    workflowRuns: new Map(),
    setWorkflowRun: vi.fn(),
    activeTab: 'goals',
    setActiveTab: vi.fn(),
    role: 'member',
    legacy: { open: false, page: null, beforeId: null },
    setLegacy: vi.fn(),
    picker: { open: false, beforeId: null, nextBeforeId: null, tasks: [] },
    setPicker: vi.fn(),
    resetEpoch: 0,
    notice: vi.fn(),
    clear: vi.fn(),
    action: vi.fn(async (run) => {
      await run();
    }),
    authenticate: vi.fn(async () => {}),
    authorized: vi.fn(async () => ({})),
    api: vi.fn(async () => ({})),
    discardDecisions: vi.fn(),
    submitDecision: vi.fn(async () => ({})),
    refresh: vi.fn(async () => {}),
    confirmChange: vi.fn(),
    closeLegacy: vi.fn(),
    resetPicker: vi.fn(),
    refs: {
      mainRef: createRef<HTMLElement>(),
      emailRef: createRef<HTMLInputElement>(),
      headingRef: createRef<HTMLHeadingElement>(),
      detailRef: createRef<HTMLElement>(),
      inboxRef: createRef<HTMLDivElement>(),
      messageRef: createRef<HTMLTextAreaElement>(),
      legacyRef: createRef<HTMLDivElement>(),
      legacyToggleRef: createRef<HTMLButtonElement>(),
      filterSelectRef: createRef<HTMLSelectElement>(),
      createDialogRef: createRef<HTMLDialogElement>(),
      decisionDialogRef: createRef<HTMLDialogElement>(),
      taskListRef: createRef<HTMLDivElement>(),
      idsRef: createRef<HTMLInputElement>(),
    },
    ...overrides,
  } as ConsoleController;
}

describe('WorkflowPanel', () => {
  it('loads skill templates and confirmation-gates launching a workflow', async () => {
    const { spy, api } = mockApi(async (path: string) => {
      if (path === 'skills') {
        return {
          templates: [
            { skill: 'learning-sequence/v1', description: 'Follow each task in order.' },
          ],
        };
      }
      return {
        run_id: RUN_ID,
        goal_id: GOAL_ID,
        skill: 'learning-sequence/v1',
        state: 'active',
        version: 1,
        steps: [{ task_id: 1, depends_on: [] }],
      };
    });
    const confirmChange = vi.fn();
    const ctrl = makeCtrl({ api, confirmChange });
    render(<WorkflowPanel ctrl={ctrl} goal={makeGoal()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Browse templates' }));
    await waitFor(() => expect(screen.getByText('learning-sequence/v1')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Launch' }));
    expect(confirmChange).toHaveBeenCalledOnce();
    await confirmChange.mock.calls[0][3]();
    expect(spy).toHaveBeenCalledWith(
      'skills/launch',
      { skill: 'learning-sequence/v1', goal_id: GOAL_ID },
      true,
      expect.any(Function),
      201,
    );
  });

  it('displays failed workflow steps and calls retry with version and Idempotency-Key', async () => {
    const failedRun: WorkflowRun = {
      run_id: RUN_ID,
      goal_id: GOAL_ID,
      state: 'failed',
      version: 3,
      batches_used: 2,
      retries: 1,
      failure_reason: 'max_attempts',
      steps: [
        { task_id: 10, depends_on: [], state: 'completed', attempts: 1 },
        { task_id: 11, depends_on: [10], state: 'failed', attempts: 3 },
      ],
    };
    const { spy, api } = mockApi(async () => ({ ...failedRun, state: 'active', version: 4 }));
    const confirmChange = vi.fn();
    const ctrl = makeCtrl({
      api,
      confirmChange,
      workflowRuns: new Map([[RUN_ID, failedRun]]),
    });
    render(<WorkflowPanel ctrl={ctrl} goal={makeGoal({ run_id: RUN_ID })} />);

    expect(screen.getByText('Failure: max_attempts')).toBeInTheDocument();
    expect(screen.getByText('Task #11')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry workflow' }));
    expect(confirmChange).toHaveBeenCalledOnce();
    await confirmChange.mock.calls[0][3]();
    expect(spy).toHaveBeenCalledWith(
      `workflows/${RUN_ID}/retry`,
      { version: 3 },
      true,
      expect.any(Function),
    );
  });
});

describe('WatchPanel', () => {
  it('loads inbox and subscriptions, validates quiet hours, and saves via PUT', async () => {
    const notice = vi.fn();
    const { spy, api } = mockApi(async (path: string) => {
      if (path === 'watches') {
        return {
          subscriptions: [
            {
              source: 'task',
              timezone: 'UTC',
              muted: false,
              quiet_start: '22:00',
              quiet_end: '07:00',
            },
          ],
        };
      }
      if (path === 'watches/inbox') {
        return {
          notifications: [
            {
              activity_event_id: 4,
              entity_id: 99,
              kind: 'task_completed',
              source: 'task',
              received_at: '2030-01-01T10:00:00Z',
              delivered_at: '2030-01-01T10:01:00Z',
            },
          ],
        };
      }
      return { subscriptions: [] };
    });
    const ctrl = makeCtrl({ api, notice });
    render(<WatchPanel ctrl={ctrl} />);

    fireEvent.click(screen.getByRole('button', { name: 'Load activity' }));
    await waitFor(() => expect(screen.getByText('Task completed')).toBeInTheDocument());

    const startInput = screen.getByLabelText('Quiet start (HH:MM)', { selector: '#watch-start-calendar' });
    fireEvent.change(startInput, { target: { value: '23:00' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save watch' })[1]);
    expect(notice).toHaveBeenCalledWith(
      'Set two different HH:MM quiet-hour boundaries or leave both empty.',
      true,
    );

    const endInput = screen.getByLabelText('Quiet end (HH:MM)', { selector: '#watch-end-calendar' });
    fireEvent.change(endInput, { target: { value: '06:00' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save watch' })[1]);
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        'watches/calendar',
        expect.objectContaining({ confirmation: 'SUBSCRIBE', quiet_start: '23:00', quiet_end: '06:00' }),
        false,
        expect.any(Function),
        200,
        { method: 'PUT' },
      ),
    );
  });
});

describe('SearchPanel', () => {
  it('renders note matches and passes scoped 403 handler for disabled semantic search', async () => {
    const { spy, api } = mockApi(async () => ({
      matches: [
        {
          note_id: 12,
          title: 'Raft reading note',
          excerpt: 'Leader election safety invariants.',
          created_at: '2030-01-02T09:00:00Z',
          score: 0.84,
          source: 'lexical',
        },
      ],
    }));
    const ctrl = makeCtrl({ api });
    render(<SearchPanel ctrl={ctrl} />);

    fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'Raft' } });
    fireEvent.click(screen.getByLabelText('Include semantic search'));
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(screen.getByText('Raft reading note')).toBeInTheDocument());
    expect(screen.getByText('lexical · 84%')).toBeInTheDocument();
    const options = spy.mock.calls[0][5];
    expect(options?.handle403?.('Semantic context search is disabled.')).toContain('disabled');
    expect(options?.handle403?.('Access denied')).toBeUndefined();
  });
});

describe('MemoryPanel', () => {
  it('saves typed preferences via PUT and forgets via confirmation-gated DELETE', async () => {
    const savedRecord = {
      topic: 'language' as const,
      value: 'hi',
      version: 2,
      kind: 'preference' as const,
      source: 'user_confirmed' as const,
      evidence_days: [],
      updated_at: '2030-01-01T10:00:00Z',
      expires_at: '2030-02-01T10:00:00Z',
    };
    const { spy, api } = mockApi(async (_p, _b, _k, _v, _s, opts) => {
      if (opts?.method === 'PUT') return { memories: [savedRecord] };
      if (opts?.method === 'DELETE') return { deleted: true };
      return { memories: [savedRecord] };
    });
    const confirmChange = vi.fn();
    const ctrl = makeCtrl({ api, confirmChange });
    render(<MemoryPanel ctrl={ctrl} />);

    fireEvent.click(screen.getByRole('button', { name: 'Load preferences' }));
    await waitFor(() => expect(screen.getByText('v2')).toBeInTheDocument());

    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]);
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        'memories/language',
        { value: 'hi', version: 2, confirmation: 'SAVE_MEMORY', ttl_days: 30 },
        false,
        expect.any(Function),
        200,
        { method: 'PUT' },
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Forget' }));
    expect(confirmChange).toHaveBeenCalledOnce();
    await confirmChange.mock.calls[0][3]();
    expect(spy).toHaveBeenCalledWith(
      'memories/language',
      { version: 2, confirmation: 'FORGET_MEMORY' },
      false,
      expect.any(Function),
      200,
      { method: 'DELETE' },
    );
  });
});

describe('PrivacyPanel', () => {
  it('hides subject override for members and submits 202 confirmation-gated erasure requests', async () => {
    const { spy, api } = mockApi(async () => ({
      request_id: REQ_ID,
      subject_id: SUBJECT_ID,
      status: 'pending',
      requested_at: '2030-01-01T10:00:00Z',
    }));
    const confirmChange = vi.fn();
    const { rerender } = render(<PrivacyPanel ctrl={makeCtrl({ api, confirmChange, role: 'member' })} />);
    expect(screen.queryByLabelText(/Subject ID/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Request erasure' }));
    expect(confirmChange).toHaveBeenCalledOnce();
    await confirmChange.mock.calls[0][3]();
    expect(spy).toHaveBeenCalledWith(
      'privacy/erasure-requests',
      { confirmation: 'ERASE_SUBJECT_DATA' },
      false,
      expect.any(Function),
      202,
    );

    rerender(<PrivacyPanel ctrl={makeCtrl({ api, confirmChange, role: 'owner' })} />);
    expect(screen.getByLabelText(/Subject ID/)).toBeInTheDocument();
  });
});

describe('TeamPanel', () => {
  it('issues invitations, cancels them, updates roles, and revokes members with confirm=true', async () => {
    const member = {
      subject_id: SUBJECT_ID,
      external_subject: 'alice@example.test',
      role: 'member' as const,
      status: 'active',
      created_at: '2030-01-01T10:00:00Z',
      updated_at: '2030-01-01T10:00:00Z',
    };
    const { spy, api } = mockApi(async (path: string) => {
      if (path === 'tenant/members') return { members: [member] };
      if (path === 'tenant/invitations') {
        return { invitation_id: INV_ID, expires_at: '2030-01-02T10:00:00Z', role: 'viewer' };
      }
      return { status: 'ok' };
    });
    const confirmChange = vi.fn();
    render(<TeamPanel ctrl={makeCtrl({ api, confirmChange, role: 'admin' })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Load members' }));
    await waitFor(() => expect(screen.getByText('alice@example.test')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('External subject ID'), {
      target: { value: 'bob-ext' },
    });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'viewer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Issue invitation' }));
    await waitFor(() => expect(screen.getByText(INV_ID)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Cancel invitation' }));
    await confirmChange.mock.calls[0][3]();
    expect(spy).toHaveBeenCalledWith(
      `tenant/invitations/${INV_ID}`,
      undefined,
      false,
      undefined,
      200,
      { method: 'DELETE' },
    );

    fireEvent.change(screen.getByLabelText('Role for alice@example.test'), {
      target: { value: 'admin' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update role' }));
    await confirmChange.mock.calls[1][3]();
    expect(spy).toHaveBeenCalledWith(
      `tenant/members/${SUBJECT_ID}`,
      { role: 'admin' },
      false,
      undefined,
      200,
      { method: 'PATCH' },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await confirmChange.mock.calls[2][3]();
    expect(spy).toHaveBeenCalledWith(
      `tenant/members/${SUBJECT_ID}?confirm=true`,
      undefined,
      false,
      undefined,
      200,
      { method: 'DELETE' },
    );
  });
});

describe('App role-gated navigation', () => {
  it('shows Team tab only to admin/owner roles', async () => {
    const stubFetch = (role: string) =>
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/auth/sign-in') {
          return new Response(
            JSON.stringify({
              subject_id: SUBJECT_ID,
              tenant_id: TENANT_ID,
              role,
              id_token: 'id-tok',
              refresh_token: 'ref-tok',
              expires_in: 3600,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === '/api/console/overview') {
          return new Response(
            JSON.stringify({ goals: [makeGoal()], updated_at: '2030-01-01T12:00:00Z' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === '/api/approvals') return new Response(JSON.stringify({ approvals: [] }));
        if (url === '/api/bookings') return new Response(JSON.stringify({ bookings: [] }));
        return new Response('{}', { status: 404 });
      });

    const origAny = Object.getOwnPropertyDescriptor(AbortSignal, 'any');
    const origTimeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout');
    Object.defineProperty(AbortSignal, 'any', {
      configurable: true,
      writable: true,
      value: (signals: AbortSignal[]) => signals[0],
    });
    Object.defineProperty(AbortSignal, 'timeout', {
      configurable: true,
      writable: true,
      value: () => new AbortController().signal,
    });
    vi.stubGlobal('fetch', stubFetch('member'));
    try {
      render(<App />);
      fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'm@example.test' } });
      fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Activity' })).toBeInTheDocument());
      expect(screen.queryByRole('tab', { name: 'Team' })).toBeNull();
    } finally {
      if (origAny) Object.defineProperty(AbortSignal, 'any', origAny);
      else delete (AbortSignal as unknown as Record<string, unknown>).any;
      if (origTimeout) Object.defineProperty(AbortSignal, 'timeout', origTimeout);
      else delete (AbortSignal as unknown as Record<string, unknown>).timeout;
      vi.unstubAllGlobals();
    }
  });
});
