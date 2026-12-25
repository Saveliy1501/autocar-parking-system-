import { Link } from 'react-router-dom';

const NotFoundPage = () => (
  <div className="page not-found">
    <div className="not-found__code mono">404</div>
    <p>Такой страницы нет — возможно, место было перенумеровано.</p>
    <Link to="/" className="btn btn--primary">
      На главную
    </Link>
  </div>
);

export default NotFoundPage;
