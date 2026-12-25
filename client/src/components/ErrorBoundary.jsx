import { Component } from 'react';

// Классовый компонент-предохранитель: перехватывает ошибки рендера дочерних компонентов.
export default class ErrorBoundary extends Component {
  static defaultProps = { fallbackTitle: 'Что-то пошло не так' };

  constructor(props) {
    super(props);
    this.state = { error: null };
    this.handleReset = this.handleReset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleReset() {
    this.setState({ error: null });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="panel alert alert--error">
          <h2>{this.props.fallbackTitle}</h2>
          <p className="mono">{this.state.error.message}</p>
          <button type="button" className="btn btn--primary" onClick={this.handleReset}>
            Попробовать снова
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
