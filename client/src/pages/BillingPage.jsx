import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import BillingManager from '../components/BillingManager.jsx';

export default function BillingPage() {
  const [params] = useSearchParams();
  const { config } = useAuth();

  // onPayment / onCustomerNotify — точки расширения (например, аналитика); здесь пишем в консоль.
  const onPayment = (payment) => console.info('[billing] оплата', payment._id, payment.amount);
  const onCustomerNotify = ({ client, channel }) => console.info('[billing] уведомление', client._id, channel);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Оплаты и бронирования</h1>
      </div>
      <BillingManager
        key={`${params.get('space')}-${params.get('client')}`}
        initialSpaceId={params.get('space') || ''}
        initialClientId={params.get('client') || ''}
        ttlMinutes={config.reservationTtlMinutes}
        onPayment={onPayment}
        onCustomerNotify={onCustomerNotify}
      />
    </div>
  );
}
