import { ChatView } from "@/components/chat-view";

export default async function Page({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  return <ChatView key={project || "new"} chatId={null} projectId={project || null} />;
}
