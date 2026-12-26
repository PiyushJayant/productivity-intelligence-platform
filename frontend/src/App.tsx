import { ApprovalsInbox } from './components/ApprovalsInbox';
import { ChatPanel } from './components/ChatPanel';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoalDetail } from './components/GoalDetail';
import { GoalsRail } from './components/GoalsRail';
import { Header } from './components/Header';
import { MemoryPanel } from './components/MemoryPanel';
import { NewGoalDialog } from './components/NewGoalDialog';
import { PrivacyPanel } from './components/PrivacyPanel';
import { SearchPanel } from './components/SearchPanel';
import { SignInView } from './components/SignInView';
import { TeamPanel } from './components/TeamPanel';
import { WatchPanel } from './components/WatchPanel';
import type { WorkspaceTab } from './lib/types';
import { useConsoleState } from './state/useConsoleState';

export function App() {
  const ctrl = useConsoleState();
  const disabled = ctrl.busy || !ctrl.trustedOrigin;
  const isAdmin = ctrl.role === 'admin' || ctrl.role === 'owner';
  const filtered = ctrl.goals.filter((g) => ctrl.filter === 'all' || ctrl.filter === g.state);
  const focus = filtered.find((g) => g.goal_id === ctrl.selected) || filtered[0];

  const tabs: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
    { id: 'goals', label: 'Goals' },
    { id: 'activity', label: 'Activity' },
    { id: 'search', label: 'Search' },
    { id: 'preferences', label: 'Preferences' },
    { id: 'privacy', label: 'Privacy' },
    ...(isAdmin ? [{ id: 'team' as const, label: 'Team' }] : []),
  ];

  const openNewGoal = () => {
    ctrl.resetPicker();
    ctrl.setDeadlineZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    ctrl.setCreateAlert('');
    ctrl.refs.createDialogRef.current?.showModal();
  };

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header ctrl={ctrl} />
      <main
        ref={ctrl.refs.mainRef}
        id="main"
        aria-busy={ctrl.busy ? 'true' : undefined}
      >
        <p
          id="notice"
          role={ctrl.noticeError ? 'alert' : 'status'}
          aria-live={ctrl.noticeError ? 'assertive' : 'polite'}
          className={ctrl.noticeError ? 'error' : undefined}
        >
          {ctrl.noticeText}
        </p>
        <SignInView ctrl={ctrl} />
        <section id="workspace" hidden={!ctrl.signedIn} aria-labelledby="heading">
          <div className="between">
            <h1 ref={ctrl.refs.headingRef} id="heading" tabIndex={-1}>
              Goals
            </h1>
            <button
              id="new"
              type="button"
              className="primary"
              disabled={disabled}
              onClick={openNewGoal}
            >
              + New goal
            </button>
          </div>
          <div className="tabs" role="tablist" aria-label="Workspace sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={ctrl.activeTab === tab.id}
                className={ctrl.activeTab === tab.id ? 'tab active' : 'tab'}
                disabled={disabled}
                onClick={() => ctrl.setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div hidden={ctrl.activeTab !== 'goals'}>
            <ChatPanel ctrl={ctrl} />
            <div className="layout">
              <GoalsRail ctrl={ctrl} filtered={filtered} focus={focus} />
              <GoalDetail ctrl={ctrl} focus={focus} />
              <ApprovalsInbox ctrl={ctrl} />
            </div>
          </div>
          <div hidden={ctrl.activeTab !== 'activity'}>
            <WatchPanel key={`watch-${ctrl.resetEpoch}`} ctrl={ctrl} />
          </div>
          <div hidden={ctrl.activeTab !== 'search'}>
            <SearchPanel key={`search-${ctrl.resetEpoch}`} ctrl={ctrl} />
          </div>
          <div hidden={ctrl.activeTab !== 'preferences'}>
            <MemoryPanel key={`memory-${ctrl.resetEpoch}`} ctrl={ctrl} />
          </div>
          <div hidden={ctrl.activeTab !== 'privacy'}>
            <PrivacyPanel key={`privacy-${ctrl.resetEpoch}`} ctrl={ctrl} />
          </div>
          {isAdmin && (
            <div hidden={ctrl.activeTab !== 'team'}>
              <TeamPanel key={`team-${ctrl.resetEpoch}`} ctrl={ctrl} />
            </div>
          )}
        </section>
      </main>
      <NewGoalDialog key={ctrl.resetEpoch} ctrl={ctrl} />
      <ConfirmDialog ctrl={ctrl} />
    </>
  );
}
