import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookmarkPlus,
  Building2,
  CheckCircle2,
  Cloud,
  FolderOpen,
  LogIn,
  LogOut,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import { signInWithGoogle, signOutUser } from '../firebase/firebaseClient';
import {
  deleteCloudProject,
  deleteCompanyPreset,
  listCompanyPresets,
  listUserProjects,
  loadOrInitUserProfile,
  saveCloudProject,
  saveCompanyPreset,
  updateCloudProjectStatus,
  updateUserCompanyProfile,
  type CloudCompanyPreset,
  type CloudUserProfile,
  type CloudWinterGardenProject,
} from '../firebase/projectStore';
import type { QuoteCurrency } from '../firebase/schemaConstraints';

export interface CloudProjectsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly user: User | null;
  readonly authReady: boolean;
  readonly currentParams: WinterGardenParams;
  readonly activeProjectId: string | null;
  readonly activeProjectName: string;
  readonly activeClientName: string;
  readonly marginPercent: number;
  readonly vatPercent: number;
  readonly currency: QuoteCurrency;
  readonly onLoadProject: (project: CloudWinterGardenProject) => void;
  readonly onLoadPreset: (preset: CloudCompanyPreset) => void;
  readonly onProjectSaved: (projectId: string, projectName: string, clientName: string) => void;
  readonly onProfileUpdated?: (profile: CloudUserProfile) => void;
}

export function CloudProjectsModal({
  isOpen,
  onClose,
  user,
  authReady,
  currentParams,
  activeProjectId,
  activeProjectName,
  activeClientName,
  marginPercent,
  vatPercent,
  currency,
  onLoadProject,
  onLoadPreset,
  onProjectSaved,
  onProfileUpdated,
}: CloudProjectsModalProps) {
  const [projects, setProjects] = useState<readonly CloudWinterGardenProject[]>([]);
  const [presets, setPresets] = useState<readonly CloudCompanyPreset[]>([]);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [companyDraft, setCompanyDraft] = useState('');
  const [projectNameDraft, setProjectNameDraft] = useState(activeProjectName);
  const [clientNameDraft, setClientNameDraft] = useState(activeClientName);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    setProjectNameDraft(activeProjectName);
    setClientNameDraft(activeClientName);
  }, [activeProjectName, activeClientName]);

  const refreshCloudData = async (currentUser: User) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [prof, projs, pres] = await Promise.all([
        loadOrInitUserProfile(currentUser),
        listUserProjects(currentUser.uid),
        listCompanyPresets(currentUser.uid),
      ]);
      setProfile(prof);
      setCompanyDraft(prof.companyName);
      setProjects(projs);
      setPresets(pres);
      onProfileUpdated?.(prof);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && authReady && user) {
      void refreshCloudData(user);
    }
  }, [isOpen, authReady, user?.uid]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveProject = async (asNew = false) => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const savedId = await saveCloudProject(user.uid, {
        existingProjectId: asNew ? undefined : activeProjectId ?? undefined,
        projectName: projectNameDraft,
        clientName: clientNameDraft,
        params: currentParams,
        unitMarginPercent: marginPercent,
        vatRatePercent: vatPercent,
        currency,
      });
      onProjectSaved(savedId, projectNameDraft, clientNameDraft);
      setFeedbackMsg(`Zakázka uložena do cloudu (${savedId}).`);
      await refreshCloudData(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSavePreset = async () => {
    if (!user || !presetNameDraft.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await saveCompanyPreset(user.uid, presetNameDraft.trim(), currentParams);
      setPresetNameDraft('');
      setFeedbackMsg('Firemní preset uložen do cloudu.');
      await refreshCloudData(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCompany = async () => {
    if (!user || !profile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const updated = await updateUserCompanyProfile(user.uid, profile.displayName, companyDraft);
      setProfile(updated);
      onProfileUpdated?.(updated);
      setFeedbackMsg('Název firmy pro nabídky aktualizován.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cloudové zakázky a firemní presety Cortizo"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm select-none"
    >
      <div className="flex max-h-[90vh] w-[820px] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Header */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#0098ff]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Cloudová databáze zakázek a firemních presetů (Firestore)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#64748b] hover:text-[#f1f5f9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
          {!user ? (
            <div className="border border-[#2d3340] bg-[#14161c] p-6 text-center space-y-3">
              <div className="text-sm font-bold text-[#f1f5f9]">
                Přihlášení konstruktéra / B2B účtu
              </div>
              <p className="text-[#94a3b8] max-w-md mx-auto">
                Přihlaste se účtem Google pro synchronizaci rozpracovaných zimních zahrad, firemních presetů a schválených nabídek napříč zařízeními.
              </p>
              <button
                type="button"
                disabled={!authReady}
                onClick={handleGoogleSignIn}
                className="inline-flex cursor-pointer items-center gap-2 border border-[#0098ff] bg-[#0098ff] px-4 py-2 text-xs font-bold uppercase text-white hover:bg-[#0080d8] disabled:opacity-40"
              >
                <LogIn className="h-4 w-4" />
                <span>Přihlásit se přes Google</span>
              </button>
            </div>
          ) : (
            <>
              {/* Account & Company bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2d3340] bg-[#14161c] p-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#0098ff]" />
                  <div>
                    <div className="font-bold text-[#f1f5f9]">{profile?.displayName ?? user.displayName ?? 'Konstruktér'}</div>
                    <div className="text-[10px] text-[#64748b] font-mono">UID: {user.uid}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={companyDraft}
                    onChange={(e) => setCompanyDraft(e.target.value)}
                    placeholder="Název firmy do PDF nabídek"
                    className="w-52 border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#f1f5f9]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCompany}
                    className="cursor-pointer border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
                  >
                    Uložit firmu
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#94a3b8] hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Odhlásit</span>
                  </button>
                </div>
              </div>

              {/* Save current project */}
              <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                  Uložit aktuální 3D sestavu ({currentParams.widthMm} × {currentParams.depthMm} mm, {currentParams.footprintShape ?? 'rectangle'})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={projectNameDraft}
                    onChange={(e) => setProjectNameDraft(e.target.value)}
                    placeholder="Název zakázky"
                    className="sm:col-span-2 border border-[#2d3340] bg-[#181b22] px-2 py-1.5 text-xs text-[#f1f5f9]"
                  />
                  <input
                    type="text"
                    value={clientNameDraft}
                    onChange={(e) => setClientNameDraft(e.target.value)}
                    placeholder="Zákazník / Investor"
                    className="border border-[#2d3340] bg-[#181b22] px-2 py-1.5 text-xs text-[#f1f5f9]"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSaveProject(false)}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 border border-[#0098ff] bg-[#0098ff] px-2 py-1.5 text-[10.5px] font-bold uppercase text-white hover:bg-[#0080d8] disabled:opacity-40"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{activeProjectId ? 'Aktualizovat' : 'Uložit'}</span>
                    </button>
                    {activeProjectId && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleSaveProject(true)}
                        title="Uložit jako novou kopii zakázky"
                        className="cursor-pointer border border-[#2d3340] bg-[#1c2027] px-2 py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
                      >
                        Kopie
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="border border-[#ef4444]/60 bg-[#ef4444]/10 p-2 text-[11px] text-[#fca5a5] font-mono">
                  {errorMsg}
                </div>
              )}
              {feedbackMsg && (
                <div className="border border-[#10b981]/50 bg-[#10b981]/10 p-2 text-[11px] text-[#6ee7b7]">
                  {feedbackMsg}
                </div>
              )}

              {/* Saved projects table */}
              <div>
                <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
                  Uložené zakázky ({projects.length})
                </div>
                <div className="border border-[#2d3340] bg-[#14161c] divide-y divide-[#2d3340] max-h-52 overflow-y-auto">
                  {projects.length === 0 ? (
                    <div className="p-4 text-center text-[#64748b]">
                      Zatím nemáte žádné uložené cloudové zakázky.
                    </div>
                  ) : (
                    projects.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3 py-2 hover:bg-[#1c2027]">
                        <div>
                          <div className="font-bold text-[#f1f5f9] flex items-center gap-2">
                            <span>{p.projectName}</span>
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-mono uppercase border ${
                                p.status === 'approved'
                                  ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#10b981]'
                                  : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8]'
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#94a3b8] font-mono">
                            {p.clientName} · {p.params.widthMm}×{p.params.depthMm} mm ({p.params.footprintShape ?? 'rectangle'}) · {p.params.rafterCount} krokví
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadProject(p);
                              onClose();
                            }}
                            className="flex cursor-pointer items-center gap-1 border border-[#0098ff]/60 bg-[#1c2536] px-2 py-1 text-[10px] font-semibold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                          >
                            <FolderOpen className="h-3 w-3" />
                            <span>Otevřít</span>
                          </button>
                          {p.status !== 'approved' && (
                            <button
                              type="button"
                              title="Schválit a uzamknout zakázku do výroby"
                              onClick={() => {
                                void updateCloudProjectStatus(p.id, 'approved').then(() => refreshCloudData(user));
                              }}
                              className="cursor-pointer border border-[#2d3340] bg-[#1c2027] p-1 text-[#94a3b8] hover:border-[#10b981] hover:text-[#10b981]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Smazat zakázku"
                            onClick={() => {
                              void deleteCloudProject(p.id).then(() => refreshCloudData(user));
                            }}
                            className="cursor-pointer border border-[#2d3340] bg-[#1c2027] p-1 text-[#94a3b8] hover:border-[#ef4444] hover:text-[#ef4444]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Company Presets */}
              <div className="border-t border-[#2d3340] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    Firemní presety ({presets.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={presetNameDraft}
                      onChange={(e) => setPresetNameDraft(e.target.value)}
                      placeholder="Název nového presetu…"
                      className="w-48 border border-[#2d3340] bg-[#14161c] px-2 py-1 text-[11px] text-[#f1f5f9]"
                    />
                    <button
                      type="button"
                      disabled={loading || !presetNameDraft.trim()}
                      onClick={() => void handleSavePreset()}
                      className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff] disabled:opacity-40"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      <span>Uložit preset</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {presets.map((pr) => (
                    <div key={pr.id} className="flex items-center justify-between border border-[#2d3340] bg-[#14161c] px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPreset(pr);
                          onClose();
                        }}
                        className="text-left flex-1 cursor-pointer hover:text-[#0098ff]"
                      >
                        <div className="font-semibold text-[#e2e8f0]">{pr.presetName}</div>
                        <div className="text-[9.5px] text-[#64748b] font-mono">
                          {pr.params.widthMm}×{pr.params.depthMm} mm · {pr.params.footprintShape ?? 'rectangle'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteCompanyPreset(pr.id).then(() => refreshCloudData(user));
                        }}
                        className="cursor-pointer text-[#64748b] hover:text-[#ef4444] p-1"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
