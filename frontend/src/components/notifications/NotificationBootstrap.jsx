import { useContext, useEffect } from 'react';
import { AuthContext } from '../../context/AuthContext';
import {
  registerNotificationServiceWorker,
  syncExistingPushSubscription,
  supportsPushNotifications
} from '../../services/notifications';

const NotificationBootstrap = () => {
  const { user } = useContext(AuthContext);

  useEffect(() => {
    if (!user || !supportsPushNotifications()) {
      return undefined;
    }

    let ignore = false;

    const initializeNotifications = async () => {
      try {
        await registerNotificationServiceWorker();
        if (!ignore) {
          await syncExistingPushSubscription();
        }
      } catch (error) {
        console.error('Failed to initialize browser notifications', error);
      }
    };

    void initializeNotifications();

    return () => {
      ignore = true;
    };
  }, [user]);

  return null;
};

export default NotificationBootstrap;
