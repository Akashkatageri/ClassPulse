import { useEffect, useRef, useState } from 'react';
import { vibrate } from './browser.js';

/**
 * Synthesize a brief chime on the teacher's device.
 * The oscillator stops on its own, so one spike cannot leave a sound playing.
 */
function playChime(context) {
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 560;
  gain.gain.setValueAtTime(0.045, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(start + 0.4);
}

/**
 * Trigger only when a new spike starts. Regular room updates keep the alert quiet.
 * Audio must first be enabled by a teacher gesture to satisfy browser autoplay rules.
 */
export function useSpikeAlert(spike, haptics = false) {
  const [enabled, setEnabled] = useState(false);
  const [soundNotice, setSoundNotice] = useState('');
  const audio = useRef(null);
  const previousSpike = useRef(false);

  useEffect(() => {
    const starts = spike && !previousSpike.current;
    previousSpike.current = spike;
    if (!starts) return;
    if (haptics) vibrate([200, 100, 200]);
    if (enabled && audio.current?.state === 'running') {
      try {
        playChime(audio.current);
      } catch {
        setSoundNotice('The notification sound could not play. Visual alerts are still active.');
      }
    }
  }, [spike, enabled, haptics]);

  async function toggleSound() {
    if (enabled) {
      setEnabled(false);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setEnabled(true);
      setSoundNotice('');
    } catch {
      setSoundNotice('Sound is unavailable on this device. Visual alerts are still active.');
    }
  }

  return { enabled, soundNotice, toggleSound };
}
