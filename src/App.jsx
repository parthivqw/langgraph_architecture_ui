import { useEffect, useState, useRef } from "react";

const GENERATE_API = "http://localhost:8000/generate";
const CONTINUE_API = "http://localhost:8000/continue";

function App() {
  const [logs, setLogs] = useState([]);
  const [steps, setSteps] = useState([]);
  const [stepCounter, setStepCounter] = useState(1);
  const [threadId, setThreadId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedService, setSelectedService] = useState("sales");
  const logsEndRef = useRef(null);
  const stepsEndRef = useRef(null);

  const addLog = (title, details = "", status = "active") => {
    setLogs((prev) => [
      ...prev,
      { title, details, status, id: Date.now() + Math.random() },
    ]);
    setTimeout(() => {
      logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleApiResponse = (data) => {
    if (data.status === "requires_input") {
      setThreadId(data.thread_id);
      renderNewStep(data.questions[0]);
    } else if (data.status === "success") {
      markLastStepCompleted();
      addLog("Workflow Complete", "Final result generated successfully.", "completed");
      renderFinalResult(data);
    }
  };

  const sendRequest = async (endpoint, payload, buttonRef = null) => {
    if (buttonRef) {
      buttonRef.textContent = "Processing...";
      buttonRef.disabled = true;
    }
    setLoading(true);
    addLog("API Request", `Sending request to ${endpoint}`, "active");
    
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || 'API call failed');
      }
      
      const data = await res.json();
      handleApiResponse(data);
    } catch (err) {
      addLog("API Error", err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const markLastStepCompleted = () => {
    setSteps((prev) => {
      const updated = [...prev];
      if (updated.length > 0) {
        const lastStep = updated[updated.length - 1];
        const answers = getAnswerSummary(lastStep);
        addLog(`Step ${lastStep.id} Complete`, answers, "completed");
        updated[updated.length - 1] = { ...lastStep, completed: true };
      }
      return updated;
    });
  };

  const getAnswerSummary = (step) => {
    if (step.userAnswer) {
      if (Array.isArray(step.userAnswer)) {
        return `Selected ${step.userAnswer.length} option(s)`;
      }
      return `Selected: ${step.userAnswer}`;
    }
    return "User input completed";
  };

  // NEW: Reset and start flow function
  const resetAndStartFlow = (service) => {
    // Reset all state
    setSteps([]);
    setStepCounter(1);
    setThreadId(null);
    setLoading(false);
    setSelectedService(service);
    setLogs([{ 
      title: "System Initialized", 
      details: "Ready for user interaction.", 
      status: "completed",
      id: Date.now()
    }]);

    // Start the flow immediately
    addLog("Generation Started", `Service: ${service}, Mode: Interactive`, "active");
    sendRequest(GENERATE_API, { service: service, mode: "interactive" });
  };

  const handleSubmit = (stepId, e) => {
    e.preventDefault();
    const form = e.target.closest('.step-content');
    const userAnswers = {};

    // Collect all form inputs
    form.querySelectorAll('input, textarea').forEach(input => {
      if (input.type === 'radio' && input.checked) {
        userAnswers[input.name] = input.value;
      } else if (input.type === 'checkbox' && input.checked) {
        if (!userAnswers[input.name]) {
          userAnswers[input.name] = [];
        }
        userAnswers[input.name].push(input.value);
      } else if (input.type === 'textarea' || input.type === 'text') {
        userAnswers[input.id || input.name] = input.value;
      }
    });

    // Update step with user answer
    setSteps(prev => prev.map(step => 
      step.id === stepId ? { ...step, userAnswer: Object.values(userAnswers)[0] } : step
    ));

    addLog("Processing User Input", "Analyzing submitted responses...", "active");
    sendRequest(CONTINUE_API, { thread_id: threadId, user_answers: userAnswers }, e.target);
  };

  const renderNewStep = (question) => {
    markLastStepCompleted();
    
    const newStepId = stepCounter + 1;
    setStepCounter(newStepId);
    addLog(`Step ${newStepId} Loading`, question.text, "active");

    const newStep = {
      id: newStepId,
      title: question.ui_element === 'textarea' ? 'Input Required' : 'Selection Required',
      question: question,
      completed: false,
    };

    setSteps((prev) => [...prev, newStep]);
    
    setTimeout(() => {
      stepsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  };

  const renderFinalResult = (data) => {
    const resultStep = {
      id: stepCounter + 1,
      title: "Results",
      completed: false,
      isResult: true,
      data: data,
    };
    
    setSteps((prev) => [...prev, resultStep]);
    setTimeout(() => {
      stepsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
  };

  useEffect(() => {
    addLog("System Initialized", "Ready for user interaction.", "completed");
  }, []);

  const renderQuestion = (question, stepId) => {
    const { ui_element, text, options, id, fields } = question;

    if (ui_element === "textarea") {
      return (
        <div className="form-group">
          <label>{text}</label>
          <textarea
            id={id}
            name={id}
            className="form-textarea"
            placeholder="Enter your detailed response here..."
          />
        </div>
      );
    }

    if (ui_element === "form") {
      return fields.map((field, idx) => {
        if (field.type === "textarea") {
          return (
            <div key={idx} className="form-group">
              <label>{field.label}</label>
              <textarea
                id={field.id}
                name={field.id}
                className="form-textarea"
                placeholder="Enter details..."
              />
            </div>
          );
        }
        if (field.type === "radio") {
          return (
            <div key={idx} className="form-group">
              <label>{field.label}</label>
              <div className="option-grid">
                {field.options.map((opt, i) => (
                  <label key={i} className="option-card">
                    <input type="radio" name={field.id} value={opt} />
                    <div className="option-card-content">
                      <span>{opt}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          );
        }
        return null;
      });
    }

    if (ui_element === "radio" || ui_element === "multiselect") {
      const inputType = ui_element === "radio" ? "radio" : "checkbox";
      const isLongOptions = options.some(opt => opt.length > 60);
      const isHighlights = text.toLowerCase().includes('key highlights') || 
                          text.toLowerCase().includes('java bootcamp');

      if (isHighlights) {
        return (
          <>
            <div className="question-text">{text}</div>
            <div className="highlights-grid">
              <div className="highlight-card">
                <div className="highlight-title">💼 Job Placement Support</div>
                <div className="highlight-features">
                  <span className="feature-tag">100% Support</span>
                  <span className="feature-tag">Certified Instructors</span>
                  <span className="feature-tag">Real Projects</span>
                </div>
              </div>
              <div className="highlight-card">
                <div className="highlight-title">👥 Small Cohorts</div>
                <div className="highlight-features">
                  <span className="feature-tag">Career Coaching</span>
                  <span className="feature-tag">Interview Prep</span>
                </div>
              </div>
              <div className="highlight-card">
                <div className="highlight-title">🚀 Hands-On Labs</div>
                <div className="highlight-features">
                  <span className="feature-tag">Cloud Integration</span>
                  <span className="feature-tag">Portfolio Review</span>
                </div>
              </div>
            </div>
            <div className="cta-section">
              <div className="cta-title">Call-to-Action Links</div>
              <div className="cta-grid">
                <div className="cta-card">
                  <div className="cta-title-text">Enroll Now →</div>
                  <div className="cta-link">www.javabootcamp.com</div>
                </div>
                <div className="cta-card primary">
                  <div className="cta-title-text">Reserve Your Spot →</div>
                  <div className="cta-link">signup.javabootcamp.com</div>
                </div>
                <div className="cta-card">
                  <div className="cta-title-text">Start Learning Today →</div>
                  <div className="cta-link">learn.javabootcamp.com</div>
                </div>
              </div>
            </div>
            <div className="option-list" style={{ marginTop: '2rem' }}>
              {options.map((opt, i) => (
                <label key={i} className="option-list-item">
                  <input type={inputType} name={id} value={opt} />
                  <div className="option-list-label">
                    <span>{opt}</span>
                  </div>
                </label>
              ))}
            </div>
          </>
        );
      }

      if (isLongOptions) {
        return (
          <>
            <div className="question-text">{text}</div>
            <div className="option-list">
              {options.map((opt, i) => (
                <label key={i} className="option-list-item">
                  <input type={inputType} name={id} value={opt} />
                  <div className="option-list-label">
                    <span>{opt}</span>
                  </div>
                </label>
              ))}
            </div>
          </>
        );
      }

      return (
        <>
          <div className="question-text">{text}</div>
          <div className="option-grid">
            {options.map((opt, i) => (
              <label key={i} className="option-card">
                <input type={inputType} name={id} value={opt} />
                <div className="option-card-content">
                  <span>{opt}</span>
                </div>
              </label>
            ))}
          </div>
        </>
      );
    }

    return <p>Unsupported UI element: {ui_element}</p>;
  };

  const renderResultContent = (data) => {
    if (data.agent_type === 'poster' && data.image_base64) {
      return (
        <div className="results-showcase">
          <div className="results-header">
            <div className="results-title">🎨 Poster Generated Successfully</div>
            <div className="results-subtitle">Your custom poster is ready for download</div>
          </div>
          <div className="poster-image-container">
            <img src={`data:image/png;base64,${data.image_base64}`} alt="Generated Poster" />
          </div>
        </div>
      );
    }

    if (data.agent_type === 'sales' && data.sales_analysis_report) {
      const report = data.sales_analysis_report;
      return (
        <div className="results-showcase">
          <div className="results-header">
            <div className="results-title">📊 Sales Analysis Complete</div>
            <div className="results-subtitle">AI-powered insights and recommendations</div>
          </div>
          <div className="results-grid">
            <div className="result-card">
              <div className="result-card-header">
                <div className="result-icon">📈</div>
                <div className="result-card-title">Strategic Insights</div>
              </div>
              <div className="insight-item">
                <div className="insight-label">Executive Summary</div>
                <div className="insight-value">
                  {report.summary || 'Comprehensive analysis completed with actionable insights.'}
                </div>
              </div>
              <div className="insight-item">
                <div className="insight-label">Predicted Intent</div>
                <div className="insight-value">
                  {data.predicted_intent || 'Growth-focused strategy recommended'}
                </div>
              </div>
              <div className="insight-item">
                <div className="insight-label">Next Best Action</div>
                <div className="insight-value">
                  {data.next_best_action || 'Implement recommended optimization strategies'}
                </div>
              </div>
            </div>
            <div className="result-card">
              <div className="result-card-header">
                <div className="result-icon">🤖</div>
                <div className="result-card-title">Model Analytics</div>
              </div>
              <div className="daily-insights">
                {report.daily_breakdown && report.daily_breakdown.length > 0 ? (
                  report.daily_breakdown.map((day, i) => (
                    <div key={i} className="daily-item">
                      <span className="daily-day">{day.day}</span>
                      <span className="daily-intent">{day.intent}</span>
                    </div>
                  ))
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                    Analytics data processed successfully
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="results-showcase">
        <div className="results-header">
          <div className="results-title">✅ Workflow Completed</div>
          <div className="results-subtitle">Process finished successfully</div>
        </div>
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)' }}>
            {data.message || 'The analysis has been completed successfully.'}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="app-container">
      <div className="main-panel">
        <div className="header">
          <h1>Agentic AI</h1>
          <p>Interactive Analysis Workflow</p>
        </div>
        <div className="workflow-container">
          {/* Service Selection - Always Clickable */}
          <div className="step-card active">
            <div className="step-header">
              <div className="step-number">1</div>
              <div className="step-title">Choose Your Service</div>
            </div>
            <div className="form-group">
              <label>Select the type of analysis you need:</label>
              <div className="service-grid">
                <div 
                  className={`service-card ${selectedService === 'sales' ? 'selected' : ''}`}
                  onClick={() => resetAndStartFlow('sales')}
                >
                  <div className="service-icon">📊</div>
                  <div className="service-title">Sales Analysis</div>
                  <div className="service-description">
                    Analyze sales data and generate insights
                  </div>
                </div>
                <div 
                  className={`service-card ${selectedService === 'poster' ? 'selected' : ''}`}
                  onClick={() => resetAndStartFlow('poster')}
                >
                  <div className="service-icon">🎨</div>
                  <div className="service-title">Poster Generator</div>
                  <div className="service-description">
                    Create professional marketing posters
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Steps */}
          {steps.map((step) => (
            <div
              key={step.id}
              className={`step-card ${step.completed ? 'completed' : 'active'}`}
              ref={step.id === steps.length ? stepsEndRef : null}
            >
              <div className="step-header">
                <div className={`step-number ${step.completed ? 'completed' : ''}`}>
                  {step.id}
                </div>
                <div className="step-title">{step.title}</div>
              </div>
              
              {step.isResult ? (
                renderResultContent(step.data)
              ) : (
                <div className="step-content">
                  {renderQuestion(step.question, step.id)}
                  <button
                    className="action-button"
                    onClick={(e) => handleSubmit(step.id, e)}
                    disabled={step.completed}
                  >
                    Continue
                  </button>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="loader">
              <div className="loader-content">
                <div className="spinner"></div>
                <span>AI Agent is processing...</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="logs-panel">
        <div className="logs-header">
          <div className="logs-title">📋 Activity Logs</div>
        </div>
        <div className="logs-content">
          {logs.map((log) => (
            <div key={log.id} className="log-entry">
              <div className="log-header">
                <span className="log-title">{log.title}</span>
                <span className={`log-status ${log.status}`}>{log.status}</span>
              </div>
              {log.details && <div className="log-details">{log.details}</div>}
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </div>
    </div>
  );
}

export default App;