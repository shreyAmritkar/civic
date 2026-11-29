import { Link } from 'react-router-dom';
import { SiteHeader, SiteFooter } from '../ui.jsx';

export default function Landing() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>Report it. Track it. Confirm it's fixed.</h1>
              <p className="lead">Potholes, broken streetlights, uncollected garbage. File the complaint, follow it step by step, and close it only when you agree the problem is gone.</p>
              <div className="cta">
                <Link className="btn btn-primary btn-lg" to="/signup">Report an issue</Link>
                <Link className="btn btn-ghost btn-lg" to="/login">Log in</Link>
              </div>
            </div>
            <div className="sample" aria-label="Example of a complaint's progress">
              <p className="tag">Example complaint</p>
              <h3>Streetlight out on Park Road</h3>
              <p className="muted small" style={{ margin: '4px 0 20px' }}>Electrical department · Due in 2 days</p>
              <ol className="tracker" aria-label="Progress: In progress">
                <li className="done">Submitted</li><li className="done">Assigned</li><li className="current" aria-current="step">In progress</li><li>Resolved</li><li>Verified</li>
              </ol>
            </div>
          </div>
        </section>

        <section className="band">
          <div className="wrap">
            <h2>How it works</h2>
            <ol className="steps">
              <li><h3>You report</h3><p>Describe the problem, mark the location and add photos.</p></li>
              <li><h3>It is routed</h3><p>The right department and official are assigned, each with a deadline.</p></li>
              <li><h3>Work gets done</h3><p>The official updates the status and you are notified each time.</p></li>
              <li><h3>You confirm</h3><p>The complaint closes only after you verify the fix, or you reopen it.</p></li>
            </ol>
          </div>
        </section>

        <section className="block">
          <div className="wrap">
            <h2>Built for everyone involved</h2>
            <div className="roles">
              <div><h3>Citizens</h3><p>File complaints, attach evidence and follow progress from your own dashboard.</p></div>
              <div><h3>Officials</h3><p>See every complaint for your department, update its status and record what was done.</p></div>
              <div><h3>Admins</h3><p>Assign complaints that could not be routed automatically and manage departments.</p></div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
