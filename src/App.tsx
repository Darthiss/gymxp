import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasVault, forgetKey, tryResume, type Unlocked } from './lib/vault';
import { setCurrentStore, Store, useStore } from './lib/store';
import { githubRemote } from './lib/github';
import { Session, type SessionCtx } from './lib/session';
import type { Account } from './lib/account';
import { useRoute } from './lib/router';
import { Setup, Unlock } from './screens/Auth';
import { Home } from './screens/Home';
import { Log } from './screens/Log';
import { SessionView } from './screens/SessionView';
import { LiftDetail, Progress } from './screens/Progress';
import { CustomExerciseEdit, Guide, GuideDetail } from './screens/Guide';
import { Awards } from './screens/Awards';
import { PrivacyPage, Settings } from './screens/Settings';
import { RoutineEdit, RoutineGuide, Routines } from './screens/Routines';
import { Backfill } from './screens/Backfill';
import { Hero } from './screens/Hero';
import { Cell, CellIcon, Sheet, ToastHost } from './components/ui';
import { Icon, type IconName } from './components/Icon';
import { Bro } from './components/Bro';
import { logHref } from './lib/today';
import { FEATURES } from './lib/features';

const AccountGate = lazy(() => import('./screens/Account'));
const Room = lazy(() => import('./screens/Room')); // Bro's gym: its code, and three.js after it, load only when it opens

type Phase =
  | { kind: 'boot' }
  | { kind: 'welcome' } // no GitHub vault on this phone: sign in to or create an account
  | { kind: 'setup' }
  | { kind: 'locked' }
  | { kind: 'open'; unlocked: Unlocked; store: Store }
  | { kind: 'account'; account: Account; store: Store };

export function App() {
  const [phase, setPhase] = useState<Phase>({ kind: 'boot' });

  const open = useCallback(async (u: Unlocked) => {
    const store = new Store(u.key, githubRemote(u.cfg));
    setCurrentStore(store);
    setPhase({ kind: 'open', unlocked: u, store });
    await store.open();
  }, []);

  const openAccount = useCallback(async (a: Account) => {
    const { remoteFor } = await import('./lib/account');
    const store = new Store(a.dataKey, remoteFor(a));
    setCurrentStore(store);
    setPhase({ kind: 'account', account: a, store });
    await store.open();
  }, []);

  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return; // StrictMode runs effects twice in dev
    booted.current = true;
    (async () => {
      if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
        const { openDemo, demoData } = await import('./dev/demo');
        const { unlocked, store } = await openDemo();
        setCurrentStore(store);
        // ?demo&account previews the account version of Settings (its buttons talk to the test project).
        if (location.search.includes('account')) setPhase({ kind: 'account', account: { userId: 'demo', email: 'you@example.com', dataKey: unlocked.key }, store });
        else setPhase({ kind: 'open', unlocked, store });
        await store.open();
        store.update((d) => Object.assign(d, demoData()), 'Demo data');
        (store as unknown as { set: (p: object) => void }).set({ status: 'synced', dirty: false });
        return;
      }
      if (!hasVault()) {
        const a = await (await import('./lib/account')).resume();
        return a ? openAccount(a) : setPhase({ kind: 'welcome' });
      }
      const u = await tryResume();
      if (u) await open(u);
      else setPhase({ kind: 'locked' });
    })();
  }, [open, openAccount]);

  const lock = useCallback(() => {
    if (phase.kind === 'open') phase.store.dispose();
    setCurrentStore(null);
    void forgetKey();
    setPhase({ kind: 'locked' });
  }, [phase]);

  const ctx = useMemo((): SessionCtx | null => {
    if (phase.kind === 'account') {
      const a = phase.account;
      const lib = () => import('./lib/account');
      return {
        kind: 'account',
        email: a.email,
        changePassword: async (current, next) => (await lib()).changePassword(a, current, next),
        newRecoveryKey: async (password) => (await lib()).newRecoveryKey(a, password),
        deleteAccount: async (password) => {
          await (await lib()).deleteAccount(a, password);
          phase.store.dispose();
          setCurrentStore(null);
          setPhase({ kind: 'welcome' });
        },
        signOut: async () => {
          phase.store.dispose();
          setCurrentStore(null);
          await (await lib()).signOut();
          setPhase({ kind: 'welcome' });
        },
      };
    }
    return phase.kind === 'open'
        ? {
            kind: 'github',
            unlocked: phase.unlocked,
            lock,
            setUnlocked: async (u: Unlocked) => {
              await phase.store.rekey(u.key, githubRemote(u.cfg));
              setPhase({ ...phase, unlocked: u });
            },
          }
        : null;
  }, [phase, lock]);

  if (phase.kind === 'boot') return <div className="auth-wrap"><Bro size={84} alive /></div>;
  if (phase.kind === 'welcome')
    return (
      <Suspense fallback={<div className="auth-wrap"><Bro size={84} alive /></div>}>
        <AccountGate onOpen={(a) => void openAccount(a)} onGithub={() => setPhase({ kind: 'setup' })} />
      </Suspense>
    );
  if (phase.kind === 'setup') return <Setup onDone={open} />;
  if (phase.kind === 'locked') return <Unlock onDone={open} />;
  return (
    <Session.Provider value={ctx}>
      <Shell />
    </Session.Provider>
  );
}

function Shell() {
  const route = useRoute();
  const { ready } = useStore();
  const [p0, p1] = route.path;
  const [menu, setMenu] = useState(false);

  let page: React.ReactNode;
  if (!ready) page = <div className="loading" style={{ padding: '28vh 0' }}><Bro size={84} alive /><p className="muted small">Loading your data…</p></div>;
  else if (p0 === 'log') page = <Log key={p1 ?? 'new'} route={route} />;
  else if (p0 === 'session' && p1) page = <SessionView id={p1} />;
  else if (p0 === 'progress') page = <Progress route={route} />;
  else if (p0 === 'lift' && p1) page = <LiftDetail id={p1} />;
  else if (p0 === 'guide' && p1) page = <GuideDetail id={p1} />;
  else if (p0 === 'guide') page = <Guide />;
  else if (p0 === 'guide-edit' && p1) page = <CustomExerciseEdit key={p1} id={p1} />;
  else if (p0 === 'awards') page = <Awards route={route} />;
  else if (p0 === 'settings') page = <Settings />;
  else if (p0 === 'privacy') page = <PrivacyPage />;
  else if (p0 === 'import') page = <Backfill />;
  else if (p0 === 'hero' && FEATURES.hero) page = <Hero />;
  else if (p0 === 'room') page = <Suspense fallback={<div className="loading" style={{ padding: '28vh 0' }}><Bro size={84} alive /></div>}><Room /></Suspense>;
  else if (p0 === 'routines' && p1) page = <RoutineGuide key={p1} id={p1} />;
  else if (p0 === 'routines') page = <Routines />;
  else if (p0 === 'routine-edit' && p1) page = <RoutineEdit key={p1} id={p1} />;
  else page = <Home />;

  const tab = p0 === 'progress' || p0 === 'lift' || p0 === 'session' ? 'progress' : p0 === 'guide' || p0 === 'guide-edit' ? 'guide' : p0 === 'routines' || p0 === 'routine-edit' ? 'routines' : p0 === 'awards' || p0 === 'hero' ? 'awards' : p0 === 'log' ? 'log' : 'home';
  const focus = p0 === 'log' || p0 === 'import' || p0 === 'room' || (p0 === 'routines' && !!p1); // full-screen flows (and the gym guide) hide the tab bar
  // Phones fit five tabs, so the Guide sits in the ☰ menu there; the desktop sidebar has room for it.
  const tabs: { id: string; href: string; ico: IconName; label: string; wide?: boolean }[] = [
    { id: 'home', href: '#/', ico: 'bro', label: 'Today' },
    { id: 'routines', href: '#/routines', ico: 'list', label: 'Routines' },
    { id: 'progress', href: '#/progress', ico: 'chart', label: 'Progress' },
    { id: 'guide', href: '#/guide', ico: 'book', label: 'Guide', wide: true },
    { id: 'awards', href: '#/awards', ico: 'trophy', label: 'Career' },
    { id: 'room', href: '#/room', ico: 'room', label: 'Gym' },
  ];

  return (
    <div className={`app${focus ? ' focus' : ''}`}>
      <main className="main">{page}</main>
      <nav className="tabbar" aria-label="Main">
        <a className="brand logo" href="#/"><Bro size={40} plain /><span>Bro</span></a>
        <div className="pill">
          <button className={`menu-tab${tab === 'guide' ? ' active' : ''}`} aria-label="More" onClick={() => setMenu(true)}>
            <Icon name="menu" size={22} stroke={tab === 'guide' ? 2.3 : 1.9} />
          </button>
          {tabs.map((t) => (
            <a key={t.id} href={t.href} className={[tab === t.id && 'active', t.wide && 'wide-only'].filter(Boolean).join(' ')} aria-current={tab === t.id ? 'page' : undefined}>
              <Icon name={t.ico} size={22} stroke={tab === t.id ? 2.3 : 1.9} />
              {t.label}
            </a>
          ))}
        </div>
        <a className="fab" href={logHref()} aria-label="New workout">
          <Icon name="plus" size={28} stroke={2.8} />
          <span className="lbl">New workout</span>
        </a>
      </nav>
      {menu && (
        <Sheet title="More" onClose={() => setMenu(false)}>
          <div className="group" onClick={() => setMenu(false)}>
            <Cell icon={<CellIcon name="book" color="#5e5ce6" />} title="Exercise guide" sub="Every exercise, and your own machines" href="#/guide" chevron />
            <Cell icon={<CellIcon name="download" color="#0a84ff" />} title="Import past workouts" href="#/import" chevron />
            <Cell icon={<CellIcon name="gear" color="#8e8e93" />} title="Settings" href="#/settings" chevron />
          </div>
        </Sheet>
      )}
      <ToastHost />
    </div>
  );
}
