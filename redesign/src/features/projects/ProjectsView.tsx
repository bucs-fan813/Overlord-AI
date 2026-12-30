import { Link } from "@tanstack/react-router";
import { Check, FolderOpen, FolderPlus, MessageSquare, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AssetGrid } from "@/components/studio/AssetGrid";
import { EmptyState, PageHeader } from "@/components/studio/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { timeAgo } from "@/lib/format";
import { activeProjectPref } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import { useAssets, useConversations, useProjects } from "@/services/queries";
import type { Project } from "@/services/types";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");

function NewProjectDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <FolderPlus />
          New project
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            studio.projects
              .create(name)
              .then((project) => {
                activeProjectPref.set(project.id);
                setOpen(false);
                setName("");
                toast(`${project.name} created`);
              })
              .catch(fail);
          }}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>Projects group saved assets and sessions. Stored in this browser.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="project-name">Name</Label>
            <Input id="project-name" autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Spring campaign" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim()}>
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProjectTitle({ project }: { project: Project }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <h3 className="truncate font-display text-xl">{project.name}</h3>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Rename project"
          className="shrink-0 text-muted-foreground"
          onClick={() => {
            setName(project.name);
            setEditing(true);
          }}
        >
          <Pencil />
        </Button>
      </div>
    );
  }
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        studio.projects.rename(project.id, name).then(() => setEditing(false), fail);
      }}
    >
      <Input
        autoFocus
        aria-label="Project name"
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        className="h-9 max-w-xs"
      />
      <Button type="submit" size="sm" disabled={!name.trim()}>
        Save
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
        Cancel
      </Button>
    </form>
  );
}

export function ProjectsView() {
  const { data: projects, isPending } = useProjects();
  const { data: assets = [] } = useAssets();
  const { data: conversations = [] } = useConversations();
  const activeId = activeProjectPref.use();
  const selected = projects?.find((p) => p.id === activeId) ?? null;
  const projectAssets = selected ? assets.filter((a) => a.saved && a.projectId === selected.id) : [];
  const projectSessions = selected ? conversations.filter((c) => c.projectId === selected.id) : [];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Projects"
          description="Choose a project to make it active. New images, clips and sessions are filed under the active project."
          actions={<NewProjectDialog />}
        />

        <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <nav aria-label="Projects">
            {isPending ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : (
              <ul className="space-y-1">
                {(projects ?? []).map((p) => {
                  const isActive = p.id === selected?.id;
                  const count = assets.filter((a) => a.saved && a.projectId === p.id).length;
                  const cover = assets.find((a) => a.saved && a.projectId === p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        aria-current={isActive}
                        onClick={() => activeProjectPref.set(p.id)}
                        className={cn(
                          "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border p-2 text-left transition-colors",
                          isActive ? "border-ring/60 bg-accent/50" : "border-transparent hover:bg-accent/30",
                        )}
                      >
                        {cover ? (
                          <img src={cover.url} alt="" className="size-10 rounded-md object-cover" />
                        ) : (
                          <span className="grid size-10 place-items-center rounded-md bg-muted text-muted-foreground">
                            <FolderOpen className="size-4" aria-hidden />
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {count} {count === 1 ? "asset" : "assets"}
                          </span>
                        </span>
                        {isActive ? <Check className="size-4 text-primary" aria-label="Active project" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>

          <section className="min-w-0">
            {!selected ? (
              <EmptyState
                icon={FolderOpen}
                title="No project selected"
                description="Pick a project from the list, or create one to start collecting work."
                className="rounded-lg border border-dashed"
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ProjectTitle key={selected.id} project={selected} />
                  <span className="text-xs text-muted-foreground">Active project · created {timeAgo(selected.createdAt)}</span>
                </div>
                <Tabs defaultValue="assets" className="mt-5">
                  <TabsList>
                    <TabsTrigger value="assets">Assets ({projectAssets.length})</TabsTrigger>
                    <TabsTrigger value="sessions">Sessions ({projectSessions.length})</TabsTrigger>
                  </TabsList>
                  <TabsContent value="assets" className="mt-5">
                    {projectAssets.length === 0 ? (
                      <EmptyState
                        icon={FolderOpen}
                        title="Nothing saved here yet"
                        description="Save an image to this project from its detail view, or generate with this project active."
                        action={
                          <Button asChild size="sm" variant="outline">
                            <Link to="/images">Open Images</Link>
                          </Button>
                        }
                      />
                    ) : (
                      <AssetGrid assets={projectAssets} />
                    )}
                  </TabsContent>
                  <TabsContent value="sessions" className="mt-5">
                    {projectSessions.length === 0 ? (
                      <EmptyState
                        icon={MessageSquare}
                        title="No sessions in this project"
                        description="Sessions started while this project is active are listed here."
                        action={
                          <Button asChild size="sm" variant="outline">
                            <Link to="/">New session</Link>
                          </Button>
                        }
                      />
                    ) : (
                      <ul className="divide-y rounded-lg border">
                        {projectSessions.map((c) => (
                          <li key={c.id}>
                            <Link
                              to="/chat/$conversationId"
                              params={{ conversationId: c.id }}
                              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3 hover:bg-accent/40"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">{c.title}</span>
                                <span className="block truncate text-xs text-muted-foreground">{c.preview}</span>
                              </span>
                              <span className="text-xs text-muted-foreground">{timeAgo(c.updatedAt)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TabsContent>
                </Tabs>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
