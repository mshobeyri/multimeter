import React from 'react';
import { JSONRecord } from 'mmt-core/data/CommonData';
import ReportLevelFields from '../components/ReportLevelFields';
import {
  buildJudgeEvalBlock,
  flattenJudgeChecksForUi,
  splitJudgeEvalBlock,
} from 'mmt-core/data/JudgeData';
import KVEditor from '../components/KVEditor';
import StableTextInput from '../components/StableTextInput';
import LEditor from '../components/LEditor';
import FadeIn from '../components/FadeIn';

interface TestJudgeProps {
  value: any;
  imports?: Record<string, string>;
  onChange: (value: any) => void;
  expanded?: boolean;
}

const TestJudge: React.FC<TestJudgeProps> = ({ value, imports, onChange, expanded }) => {
  const [local, setLocal] = React.useState<any>(typeof value === 'object' && value ? value : null);
  const emitTimerRef = React.useRef<number | null>(null);
  const localRef = React.useRef<any>(local);
  React.useEffect(() => { localRef.current = local; }, [local]);

  const scheduleEmit = (next: any) => {
    if (emitTimerRef.current) {
      window.clearTimeout(emitTimerRef.current);
    }
    emitTimerRef.current = window.setTimeout(() => {
      onChange(next);
    }, 160);
  };

  React.useEffect(() => {
    if (!value || typeof value !== 'object' || value === localRef.current) {
      return;
    }
    try {
      if (JSON.stringify(value) === JSON.stringify(localRef.current)) {
        return;
      }
    } catch {
      // Fall through and adopt the parent value.
    }
    setLocal(value);
  }, [value]);

  const judgeImports = React.useMemo(() => {
    if (!imports) {
      return {};
    }
    return Object.fromEntries(
        Object.entries(imports).filter(([_, p]) =>
          typeof p === 'string' && p.toLowerCase().endsWith('.mmt')));
  }, [imports]);

  const aliases = Object.keys(judgeImports);
  const currentAlias = local && typeof local === 'object' && typeof local.judge === 'string'
      ? local.judge
      : (value && typeof value === 'object' && typeof value.judge === 'string' ? value.judge : '');
  const currentId = local && typeof local === 'object' && typeof local.id === 'string' ? local.id : '';
  const currentTitle = local && typeof local === 'object' && typeof local.title === 'string' ? local.title : '';

  const expectSplit = React.useMemo(
      () => splitJudgeEvalBlock(local?.expect), [local]);
  const requireSplit = React.useMemo(
      () => splitJudgeEvalBlock(local?.require), [local]);
  const expectMetrics = React.useMemo(
      () => flattenJudgeChecksForUi(expectSplit.metrics) as JSONRecord, [expectSplit]);
  const requireMetrics = React.useMemo(
      () => flattenJudgeChecksForUi(requireSplit.metrics) as JSONRecord, [requireSplit]);
  const expectCriteria = expectSplit.criteria;
  const requireCriteria = requireSplit.criteria;

  const buildObj = (patch: Record<string, any>) => {
    const base = (local && typeof local === 'object') ? { ...local } : {};
    const next = { ...base, ...patch };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '' || v === null) {
        delete next[k];
      }
    }
    if (!next.judge) {
      next.judge = currentAlias || '';
    }
    return next;
  };

  const emit = (next: any) => {
    setLocal(next);
    scheduleEmit(next);
  };

  const report = local && typeof local === 'object' ? local.report : undefined;

  return (
    <div className="mmt-fill">
      <select
        value={aliases.includes(currentAlias) ? currentAlias : ''}
        onChange={(e) => emit(buildObj({ judge: e.target.value }))}
        className="mmt-fill"
      >
        <option value="">{aliases.length ? 'select judge' : 'no judge imports'}</option>
        {aliases.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>

      {expanded && (
        <FadeIn>
        <>
      <div className="label">Id</div>
      <div className="field-pad">
        <StableTextInput
          type="text"
          value={currentId}
          onChange={(next) => emit(buildObj({ id: next }))}
          disabled={!currentAlias}
          placeholder="id"
        />
      </div>

      <div className="label">Title</div>
      <div className="field-pad">
        <StableTextInput
          type="text"
          value={currentTitle}
          onChange={(next) => emit(buildObj({ title: next }))}
          disabled={!currentAlias}
          placeholder="title"
        />
      </div>

      <KVEditor
        label="Context"
        value={(local?.context || {}) as any}
        onChange={(kv) => emit(buildObj({ context: Object.keys(kv).length ? kv : undefined }))}
        keyPlaceholder="actual"
        valuePlaceholder={`\${reply}`}
      />

      <div className="label is-tight">Expect metrics (soft)</div>
      <div className="field-hint">
        Soft fail: report and continue. Metric names are free-form (threshold 0..1).
      </div>
      <KVEditor
        label=""
        value={expectMetrics}
        onChange={(kv) => emit(buildObj({ expect: buildJudgeEvalBlock(kv, expectCriteria) }))}
        keyPlaceholder="answerRelevance"
        valuePlaceholder="0.8"
      />
      <LEditor
        label="Expect criteria (soft)"
        value={expectCriteria}
        onChange={(list) => emit(buildObj({ expect: buildJudgeEvalBlock(expectMetrics, list) }))}
        placeholder="Add criterion..."
      />

      <div className="label is-tight">Require metrics (hard)</div>
      <div className="field-hint">
        Hard fail stops the test. Prefer lower thresholds than expect when using the same metric.
      </div>
      <KVEditor
        label=""
        value={requireMetrics}
        onChange={(kv) => emit(buildObj({ require: buildJudgeEvalBlock(kv, requireCriteria) }))}
        keyPlaceholder="contextFaithfulness"
        valuePlaceholder="0.5"
      />
      <LEditor
        label="Require criteria (hard)"
        value={requireCriteria}
        onChange={(list) => emit(buildObj({ require: buildJudgeEvalBlock(requireMetrics, list) }))}
        placeholder="Add criterion..."
      />

      <ReportLevelFields
        value={report}
        onChange={(rep) => emit(buildObj({ report: rep }))}
        labels="plain"
      />
        </>
        </FadeIn>
      )}
    </div>
  );
};

export default TestJudge;
