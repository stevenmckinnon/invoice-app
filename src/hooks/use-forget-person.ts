import {
  clearStoredChatSession,
  useChatSessionOptional,
} from "@/components/ai/ChatProvider";
import { forgetKeptDrafts } from "@/lib/editor-draft";

/**
 * Clears what this browser keeps of the person using it, for signing out and
 * for deleting the account. The open chat and a half-made invoice are theirs:
 * the next one to sign in here mustn't see them, or carry the chat into their
 * own history.
 */
export const useForgetPerson = () => {
  const chatSession = useChatSessionOptional();
  return () => {
    chatSession?.resetForSignOut();
    clearStoredChatSession();
    forgetKeptDrafts();
  };
};
