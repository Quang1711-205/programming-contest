import { useEffect } from 'react';
import { useContestStore } from '../stores/contestStore';

export const useCountdown = (isActive: boolean) => {
  const { timeRemaining, tick } = useContestStore();

  useEffect(() => {
    if (!isActive) return;

    const timer = setInterval(() => {
      tick();
    }, 1000);

    return () => clearInterval(timer);
  }, [isActive, tick]);

  const formatTime = () => {
    if (timeRemaining <= 0) return '00:00:00';

    const hours = Math.floor(timeRemaining / 3600);
    const minutes = Math.floor((timeRemaining % 3600) / 60);
    const seconds = timeRemaining % 60;

    const pad = (num: number) => String(num).padStart(2, '0');

    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  return {
    timeRemaining,
    formattedTime: formatTime(),
    isEnded: timeRemaining <= 0,
  };
};
