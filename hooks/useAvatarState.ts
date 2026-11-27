"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export type AvatarState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "hand_raised"
  | "waving"
  | "nodding";

// State priorities (higher = more important)
const STATE_PRIORITY: Record<AvatarState, number> = {
  speaking: 100,     // Highest - AI speaking
  waving: 90,        // Wave gesture
  hand_raised: 80,   // User gesture
  listening: 60,     // User speaking
  thinking: 40,      // Processing
  nodding: 30,       // Brief acknowledgment
  idle: 0,           // Lowest - default
};

interface UseAvatarStateConfig {
  onStateChange?: (state: AvatarState) => void;
}

export function useAvatarState(config?: UseAvatarStateConfig) {
  const [currentState, setCurrentState] = useState<AvatarState>("idle");
  const [handRaised, setHandRaised] = useState(false);
  const stateStack = useRef<AvatarState[]>([]);
  const noddingTimeout = useRef<NodeJS.Timeout | null>(null);
  const wavingTimeout = useRef<NodeJS.Timeout | null>(null);

  const canSwitchTo = useCallback((newState: AvatarState): boolean => {
    if (newState === "idle") return true;

    const currentPriority = STATE_PRIORITY[currentState];
    const newPriority = STATE_PRIORITY[newState];

    return newPriority >= currentPriority;
  }, [currentState]);

  const setState = useCallback((newState: AvatarState, force: boolean = false) => {
    if (force || canSwitchTo(newState)) {
      setCurrentState(newState);
      config?.onStateChange?.(newState);
    }
  }, [canSwitchTo, config]);


  const raiseHand = useCallback(() => {
    setHandRaised(true);

    if (currentState !== "speaking") {
      setState("hand_raised");
    } else {
      stateStack.current.push("hand_raised");
    }
  }, [currentState, setState]);

  const lowerHand = useCallback(() => {
    setHandRaised(false);

    if (currentState === "hand_raised") {
      setState("idle");
    }
  }, [currentState, setState]);

  const toggleHand = useCallback(() => {
    if (handRaised) {
      lowerHand();
    } else {
      raiseHand();
    }
  }, [handRaised, raiseHand, lowerHand]);

  const onAiStartSpeaking = useCallback(() => {
    setState("speaking", true);
  }, [setState]);

  const onAiStopSpeaking = useCallback(() => {
    if (handRaised) {
      setState("hand_raised");
    } else if (stateStack.current.length > 0) {
      const nextState = stateStack.current.pop()!;
      setState(nextState);
    } else {
      setState("idle");
    }
  }, [handRaised, setState]);

  const onUserStartSpeaking = useCallback(() => {
    if (currentState !== "speaking" && currentState !== "hand_raised") {
      setState("listening");
    }
  }, [currentState, setState]);

  const onUserStopSpeaking = useCallback(() => {
    if (currentState === "listening") {
      setState("thinking");
    }
  }, [currentState, setState]);

  const onProcessing = useCallback(() => {
    if (currentState !== "speaking" && currentState !== "hand_raised") {
      setState("thinking");
    }
  }, [currentState, setState]);

  const nod = useCallback(() => {
    const previousState = currentState;

    if (currentState !== "speaking") {
      setState("nodding");

      if (noddingTimeout.current) {
        clearTimeout(noddingTimeout.current);
      }

      // Return to previous state after 1 second
      noddingTimeout.current = setTimeout(() => {
        setState(previousState);
      }, 1000);
    }
  }, [currentState, setState]);

  // Wave back (auto-returns to previous state after animation)
  const wave = useCallback(() => {
    const previousState = currentState;

    if (currentState !== "speaking") {
      console.log("👋 Avatar waving back!");
      setState("waving");

      if (wavingTimeout.current) {
        clearTimeout(wavingTimeout.current);
      }

      // Return to previous state after 2 seconds (wave animation duration)
      wavingTimeout.current = setTimeout(() => {
        setState(previousState === "waving" ? "idle" : previousState);
      }, 2000);
    }
  }, [currentState, setState]);

  const reset = useCallback(() => {
    setHandRaised(false);
    stateStack.current = [];
    setState("idle", true);
  }, [setState]);

  useEffect(() => {
    return () => {
      if (noddingTimeout.current) {
        clearTimeout(noddingTimeout.current);
      }
      if (wavingTimeout.current) {
        clearTimeout(wavingTimeout.current);
      }
    };
  }, []);

  return {
    currentState,
    handRaised,

    raiseHand,
    lowerHand,
    toggleHand,
    wave,

    onAiStartSpeaking,
    onAiStopSpeaking,

    onUserStartSpeaking,
    onUserStopSpeaking,

    onProcessing,
    nod,
    reset,

    setState,
  };
}
