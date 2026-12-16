import { Link, useLocation } from 'react-router-dom';
import type { ApplicationModule } from '@nstack/core';
import { Button, Icon } from '@nstack/ui';
import { DataGridPlayground } from './data-grid-playground';

export function ApplicationPage({ module }: { module: ApplicationModule }) {
  const location = useLocation();
  const activeItem = module.navigation.find((item) => location.pathname === item.path) ?? module.navigation[0];
  const pageIcon = activeItem?.icon ?? module.icon;

  if (location.pathname === '/crm/datagrid') {
    return (
      <div className="application-page application-page--grid">
        <DataGridPlayground />
      </div>
    );
  }

  return (
    <div className="application-page">
      <div className="page-heading">
        <div className="page-heading__copy">
          <div className="eyebrow">{module.name} workspace</div>
          <h1>{activeItem?.label ?? module.name}</h1>
          <p>{module.description}</p>
        </div>
        <Button
          variant="primary"
          icon={<Icon name="plus" size={17} />}
          disabled
          title="Application features are coming in a later phase"
        >
          Create new
        </Button>
      </div>
      <div className="module-welcome">
        <div className="module-welcome__content">
          <span className="module-welcome__eyebrow"><Icon name="sparkles" size={15} /> YOUR WORKSPACE IS READY</span>
          <h2>Make room for what’s next.</h2>
          <p>This {activeItem?.label.toLowerCase() ?? module.name} workspace is ready to be configured for your team. Your tools and activity will appear here.</p>
          <Link to={module.navigation[0]?.path ?? module.route} className="welcome-link">
            Explore {module.name} <Icon name="arrow-right" size={16} />
          </Link>
        </div>
        <div className="module-welcome__art" aria-hidden="true">
          <div className="art-card art-card--back"><span /><span /><span /></div>
          <div className="art-card art-card--front"><span className="art-card__badge"><Icon name={pageIcon} size={20} /></span><span className="art-card__line" /><span className="art-card__line art-card__line--short" /><span className="art-card__pill" /></div>
          <span className="art-orbit art-orbit--one" />
          <span className="art-orbit art-orbit--two" />
        </div>
      </div>
      <div className="section-heading">
        <div><h2>Get started</h2><p>A few helpful places to begin</p></div>
      </div>
      <div className="getting-started-grid">
        <div className="getting-started-card">
          <span className="getting-started-card__icon"><Icon name={pageIcon} size={19} /></span>
          <h3>Explore your workspace</h3>
          <p>Find your way around {module.name} and discover the tools available to your team.</p>
          <Link to={activeItem?.path ?? module.route}>Open workspace <Icon name="arrow-right" size={14} /></Link>
        </div>
        <div className="getting-started-card">
          <span className="getting-started-card__icon getting-started-card__icon--green"><Icon name="users" size={19} /></span>
          <h3>Bring your team together</h3>
          <p>Set up shared spaces and make it easier for everyone to work in sync.</p>
          <a href="mailto:support@nstack.example">Learn more <Icon name="arrow-right" size={14} /></a>
        </div>
        <div className="getting-started-card">
          <span className="getting-started-card__icon getting-started-card__icon--amber"><Icon name="workflow" size={19} /></span>
          <h3>Make it your own</h3>
          <p>Shape the workspace to fit how your organization works.</p>
          <Link to={activeItem?.path ?? module.route}>View options <Icon name="arrow-right" size={14} /></Link>
        </div>
      </div>
    </div>
  );
}
