"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getSupabaseClient } from "@/lib/supabase/client";
import { describeMutationError } from "@/lib/http";
import { updateUsername } from "@/lib/profile";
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

type UsernameDialogProps = {
  userId: string;
  username: string;
  onSaved: (username: string) => void;
};

export function UsernameDialog({
  userId,
  username,
  onSaved,
}: UsernameDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(username);

  const mutation = useMutation({
    mutationFn: async (next: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase is not configured.");
      return updateUsername(supabase, userId, next);
    },
    onSuccess: (saved) => {
      // Feed cards show usernames and link to them.
      void queryClient.invalidateQueries({ queryKey: ["mainframe-feed"] });
      onSaved(saved);
      setOpen(false);
    },
  });

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setValue(username);
      mutation.reset();
    }
    setOpen(next);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    mutation.mutate(value);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button size="sm" variant="ghost" />}>
        Edit username
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit username</DialogTitle>
          <DialogDescription>
            This is your name in the feed and your profile address. Links to
            your old address will stop working.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="username" className="text-sm font-medium">
              Username
            </label>
            <Input
              id="username"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              aria-invalid={mutation.isError}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          {mutation.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {describeMutationError(
                mutation.error,
                "Failed to save your username. Please try again.",
              )}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="submit"
              size="sm"
              disabled={
                mutation.isPending || value.trim().toLowerCase() === username
              }
            >
              {mutation.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
