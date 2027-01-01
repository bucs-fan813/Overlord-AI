import { Link, useRouterState } from "@tanstack/react-router";
import {
  Boxes,
  Clapperboard,
  Cpu,
  FolderKanban,
  FlaskConical,
  Images,
  LibraryBig,
  ListChecks,
  MessageSquare,
  Plus,
  Settings,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConversations, useJobs } from "@/services/queries";
import { isJobActive } from "@/services/types";
import { newSessionSignal } from "@/features/chat/chat-ui";
import { Wordmark } from "./Wordmark";

type NavTo = "/" | "/images" | "/video" | "/library" | "/projects" | "/models" | "/jobs" | "/lab" | "/system" | "/settings";
interface NavItem {
  title: string;
  to: NavTo;
  icon: LucideIcon;
}

const PRIMARY: NavItem[] = [
  { title: "Chat", to: "/", icon: MessageSquare },
  { title: "Images", to: "/images", icon: Images },
  { title: "Video", to: "/video", icon: Clapperboard },
  { title: "Library", to: "/library", icon: LibraryBig },
  { title: "Projects", to: "/projects", icon: FolderKanban },
];

const MANAGE: NavItem[] = [
  { title: "Models", to: "/models", icon: Boxes },
  { title: "Jobs", to: "/jobs", icon: ListChecks },
  { title: "Lab", to: "/lab", icon: FlaskConical },
  { title: "System", to: "/system", icon: Cpu },
  { title: "Settings", to: "/settings", icon: Settings },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { setOpenMobile } = useSidebar();
  const { data: conversations = [] } = useConversations();
  const { data: jobs = [] } = useJobs();
  const activeJobs = jobs.filter(isJobActive).length;
  const closeMobile = () => setOpenMobile(false);

  const isActive = (to: NavTo) =>
    to === "/" ? pathname === "/" || pathname.startsWith("/chat") : pathname.startsWith(to);

  const renderItem = (item: NavItem) => (
    <SidebarMenuItem key={item.to}>
      <SidebarMenuButton asChild isActive={isActive(item.to)} tooltip={item.title}>
        <Link to={item.to} onClick={closeMobile}>
          <item.icon />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
      {item.to === "/jobs" && activeJobs > 0 ? (
        <SidebarMenuBadge className="text-primary">{activeJobs}</SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-12 justify-center px-2.5">
        <Link to="/" onClick={closeMobile} aria-label="Overwatch Studio home" className="rounded-md">
          <Wordmark />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="New session"
                  className="border border-sidebar-border bg-sidebar-accent/50 font-medium text-sidebar-accent-foreground"
                >
                  <Link
                    to="/"
                    onClick={() => {
                      closeMobile();
                      newSessionSignal.set(newSessionSignal.get() + 1);
                    }}
                  >
                    <Plus />
                    <span>New session</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {PRIMARY.map(renderItem)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="min-h-0 flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Recent</SidebarGroupLabel>
          <SidebarGroupContent className="overflow-y-auto">
            <SidebarMenu>
              {conversations.length === 0 ? (
                <li className="px-2 py-1.5 text-xs text-muted-foreground">No sessions yet</li>
              ) : (
                conversations.slice(0, 8).map((c) => (
                  <SidebarMenuItem key={c.id}>
                    <SidebarMenuButton asChild size="sm" isActive={pathname === `/chat/${c.id}`}>
                      <Link to="/chat/$conversationId" params={{ conversationId: c.id }} onClick={closeMobile}>
                        <span className="truncate">{c.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-auto">
          <SidebarGroupLabel>Manage</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{MANAGE.map(renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border px-3 py-2.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex items-center gap-2 text-xs text-muted-foreground" tabIndex={0}>
              <span className="size-2 shrink-0 rounded-full bg-success group-data-[collapsible=icon]:mx-auto" />
              <span className="truncate group-data-[collapsible=icon]:hidden">Private workspace</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="right">
            Private API · jobs run on your registered workers.
          </TooltipContent>
        </Tooltip>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
