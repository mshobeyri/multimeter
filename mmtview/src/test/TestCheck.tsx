import React from "react";
import { CheckOps } from "mmt-core/data/TestData";
import OperatorSelect from "../components/OperatorSelect";
import StableTextInput, { StableTextArea } from "../components/StableTextInput";
import ReportLevelFields, { type ReportValue } from "../components/ReportLevelFields";
import FadeIn from "../components/FadeIn";

export type { ReportValue };

export interface TestCheckValue {
  actual: string;
  op: CheckOps;
  expected: string;
  title: string;
  details: string;
  report?: ReportValue;
}

interface TestCheckProps {
  value: TestCheckValue;
  onChange: (val: TestCheckValue) => void;
  expanded?: boolean;
}

const TestCheck: React.FC<TestCheckProps> = ({ value, onChange, expanded }) => {
  const { actual, op, expected, title, details, report } = value;

  const update = (patch: Partial<TestCheckValue>) => {
    onChange({ actual, op, expected, title, details, report, ...patch });
  };

  return (
    <div className="mmt-fill">
      <div className="field-inline">
        <StableTextInput
          value={actual}
          placeholder="actual"
          className="mmt-fill"
          onChange={next => update({ actual: next })}
        />
        <OperatorSelect
          value={op}
          onChange={nextOp => update({ op: nextOp })}
          className="is-fixed"
          title="Comparison operator"
        />
        <StableTextInput
          value={expected}
          placeholder="expected"
          className="mmt-fill"
          onChange={next => update({ expected: next })}
        />
      </div>
      {expanded && (
        <FadeIn>
        <>
          <div className="label">Title</div>
          <div className="field-pad">
            <StableTextInput
              value={title}
              placeholder="Title (shown inline)"
              onChange={next => update({ title: next })}
            />
          </div>
          <div className="label">Details</div>
          <div className="field-pad">
            <StableTextArea
              value={details}
              placeholder="Details (shown in the details panel)"
              className="field-details"
              onChange={next => update({ details: next })}
            />
          </div>
          <ReportLevelFields
            value={report}
            onChange={next => update({ report: next })}
            ids={{ internal: "mmt-report-internal", external: "mmt-report-external" }}
          />
        </>
        </FadeIn>
      )}
    </div>
  );
};

export default TestCheck;
