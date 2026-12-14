import { randomUUID } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import type { ApplicationRecord } from './applications.ts';
import type { InvitationSignal } from './invitation-signals.ts';

export type StudyItem = { id: string; title: string; prompt: string; status: 'todo' | 'done' };
export type QuizQuestion = { id: string; question: string; answerGuide: string };
export type MockAnswer = { questionId: string; answer: string; feedback?: string };
export type MockSession = { id: string; startedAt: string; finishedAt?: string; status: 'active' | 'completed'; answers: MockAnswer[]; score?: number };
export type PreparationWorkspace = { id: string; invitationSignalId: string; applicationId: string; applicationVersionId: string; company: string; role: string; studyPlan: StudyItem[]; quiz: QuizQuestion[]; sessions: MockSession[]; createdAt: string; updatedAt: string; revision: number };

const read = () => setting<PreparationWorkspace[]>('preparation-workspaces') ?? [];
const write = (items: PreparationWorkspace[]) => setSetting('preparation-workspaces', items.slice(0, 500));
const now = () => new Date().toISOString();

function submittedVersion(application: ApplicationRecord) {
  const attempt = application.attempts.slice().reverse().find(item => item.state === 'succeeded');
  if (!attempt || application.state !== 'submitted') return null;
  return application.versions.find(version => version.id === attempt.applicationVersionId) ?? null;
}

function materialFor(application: ApplicationRecord) {
  const version = submittedVersion(application);
  if (!version) throw new Error('Preparation requires a successfully submitted application');
  const skills = version.brief.matchedSkills.length ? version.brief.matchedSkills : [application.brief.opportunity.title];
  const studyPlan: StudyItem[] = [
    { id: 'role-context', title: 'Understand the role', prompt: `Review ${application.company}'s product, customers and the outcomes expected from ${application.role}.`, status: 'todo' },
    { id: 'evidence-stories', title: 'Prepare evidence stories', prompt: `Prepare two concise examples that show your work with ${skills.slice(0, 3).join(', ')}.`, status: 'todo' },
    { id: 'questions', title: 'Rehearse your questions', prompt: 'Write three questions about the team, success measures and the next stage of the process.', status: 'todo' },
  ];
  const quiz: QuizQuestion[] = [
    { id: 'q-role', question: `What problem does ${application.company} appear to be solving, and why does this role matter?`, answerGuide: 'Connect the company context to the role outcomes and cite evidence from your submitted application research.' },
    { id: 'q-evidence', question: `Which submitted experience best demonstrates your fit for ${application.role}?`, answerGuide: `Use a specific result and explain how it relates to ${skills.slice(0, 2).join(' and ')}.` },
    { id: 'q-gap', question: 'What is one gap you should address honestly before the interview?', answerGuide: 'Name the gap, then explain the plan you will use to learn or compensate for it.' },
  ];
  return { version, studyPlan, quiz };
}

export function createPreparationWorkspace(signal: InvitationSignal, application: ApplicationRecord) {
  if (!['confirmed', 'corrected'].includes(signal.state)) throw new Error('Confirm the invitation evidence before preparing');
  const material = materialFor(application);
  const items = read();
  const existing = items.find(item => item.invitationSignalId === signal.id && item.applicationVersionId === material.version.id);
  if (existing) return existing;
  const timestamp = now();
  const workspace: PreparationWorkspace = { id: randomUUID(), invitationSignalId: signal.id, applicationId: application.id, applicationVersionId: material.version.id, company: application.company, role: application.role, studyPlan: material.studyPlan, quiz: material.quiz, sessions: [], createdAt: timestamp, updatedAt: timestamp, revision: 1 };
  write([workspace, ...items]);
  return workspace;
}

export function listPreparationWorkspaces() { return read(); }

export function toggleStudyItem(id: string, itemId: string, expectedRevision: number) {
  const items = read(); const workspace = items.find(item => item.id === id); if (!workspace) return null;
  if (workspace.revision !== expectedRevision) throw new Error('Preparation workspace changed; refresh before updating');
  const item = workspace.studyPlan.find(entry => entry.id === itemId); if (!item) throw new Error('Study item not found');
  item.status = item.status === 'done' ? 'todo' : 'done'; workspace.revision += 1; workspace.updatedAt = now(); write(items); return workspace;
}

export function startMockSession(id: string, expectedRevision: number) {
  const items = read(); const workspace = items.find(item => item.id === id); if (!workspace) return null;
  if (workspace.revision !== expectedRevision) throw new Error('Preparation workspace changed; refresh before starting');
  const session: MockSession = { id: randomUUID(), startedAt: now(), status: 'active', answers: [] }; workspace.sessions.push(session); workspace.revision += 1; workspace.updatedAt = now(); write(items); return { workspace, session };
}

export function answerMockSession(id: string, sessionId: string, questionId: string, answer: string, expectedRevision: number) {
  const items = read(); const workspace = items.find(item => item.id === id); if (!workspace) return null;
  if (workspace.revision !== expectedRevision) throw new Error('Preparation workspace changed; refresh before answering');
  const session = workspace.sessions.find(entry => entry.id === sessionId); if (!session || session.status !== 'active') throw new Error('Mock session is not active');
  const question = workspace.quiz.find(entry => entry.id === questionId); if (!question) throw new Error('Quiz question not found');
  const trimmed = answer.trim(); if (!trimmed || trimmed.length > 5000) throw new Error('Answer must be between 1 and 5000 characters');
  const existing = session.answers.find(entry => entry.questionId === questionId); if (existing) existing.answer = trimmed; else session.answers.push({ questionId, answer: trimmed });
  workspace.revision += 1; workspace.updatedAt = now(); write(items); return workspace;
}

export function finishMockSession(id: string, sessionId: string, expectedRevision: number) {
  const items = read(); const workspace = items.find(item => item.id === id); if (!workspace) return null;
  if (workspace.revision !== expectedRevision) throw new Error('Preparation workspace changed; refresh before finishing');
  const session = workspace.sessions.find(entry => entry.id === sessionId); if (!session || session.status !== 'active') throw new Error('Mock session is not active');
  session.status = 'completed'; session.finishedAt = now(); session.score = Math.round((session.answers.length / workspace.quiz.length) * 100); session.answers = session.answers.map(answer => ({ ...answer, feedback: answer.answer.length >= 60 ? 'Good evidence length. Tighten the result and link it to the role.' : 'Add a specific action and result so the answer is easier to evaluate.' }));
  workspace.revision += 1; workspace.updatedAt = now(); write(items); return workspace;
}

export function findPreparationWorkspace(id: string) { return read().find(item => item.id === id) ?? null; }
