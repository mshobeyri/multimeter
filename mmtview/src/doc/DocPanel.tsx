import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';

import { DocData } from 'mmt-core/data/DocData';
import { docToYaml, yamlToDoc } from 'mmt-core/parse/docParsePack';
import DocOverview from './DocOverview';
import DocSource from './DocSource';
import DocViewHTML from './DocViewHTML';
import DocViewMarkdown from './DocViewMarkdown';
import TabBar from '../components/TabBar';
import PanelRunHeader, { HeaderAction } from '../components/PanelRunHeader';
import PanelEditHeader from '../components/PanelEditHeader';
import { usePanelPage } from '../usePanelPage';
import { FileContext } from '../fileContext';
import FadePane from '../components/FadePane';
import { useVisitedPages } from '../useVisitedPages';

const DOC_VIEW_TABS = [
  { id: "html" as const, label: "HTML", icon: "code" },
  { id: "md" as const, label: "Markdown", icon: "markdown" },
];

const DOC_EDIT_TABS = [
  { id: "overview" as const, label: "Overview", icon: "search" },
  { id: "source" as const, label: "Source", icon: "folder-opened" },
];


interface DocProps {
  content: string;
  setContent: (value: string) => void;
}


const Doc: React.FC<DocProps> = ({ content, setContent }) => {
  const doc = useMemo(() => yamlToDoc(content), [content]);
  const docRef = useRef<DocData>(doc);
  const contentRef = useRef(content);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  const setDoc = React.useCallback((next: DocData | ((prev: DocData) => DocData)) => {
    const resolved = typeof next === 'function'
        ? (next as (prev: DocData) => DocData)(docRef.current)
        : next;
    docRef.current = resolved;
    const newYaml = docToYaml(resolved, contentRef.current);
    if (newYaml === contentRef.current || newYaml === '') {
      return;
    }
    contentRef.current = newYaml;
    setContent(newYaml);
  }, [setContent]);

  const [page, setPage] = usePanelPage<"view" | "edit">("view");
  const [viewTab, setViewTab] = useState<"html" | "md">("html");
  const [tab, setTab] = useState<"overview" | "source">("overview");
  const { mmtFilePath } = useContext(FileContext);
  const visited = useVisitedPages(page, mmtFilePath);

  useEffect(() => {
    setViewTab("html");
    setTab("overview");
  }, [mmtFilePath]);

  const update = (patch: Partial<DocData>) => {
    setDoc(prev => ({ ...prev, ...patch }));
  };

  return (
    <div className="panel">
      <div className="panel-box is-fill">
        <div className="api-swipe-root">
          <div
            className="api-swipe-track"
            style={{ transform: page === 'view' ? 'translateX(0%)' : 'translateX(-50%)' }}
          >
            {/* ── View page (HTML / Markdown preview + Edit button) ── */}
            <div className="api-swipe-page api-swipe-page--test">
              <div className="panel-page is-full">
                <PanelRunHeader
                  leading={
                    <TabBar
                      tabs={DOC_VIEW_TABS}
                      value={viewTab}
                      onChange={setViewTab}
                      collapseLabels={false}
                    />
                  }
                  actions={
                      <HeaderAction
                        icon="edit"
                        label="Edit Doc"
                        onClick={() => setPage('edit')}
                      />
                  }
                />
                <div className="panel-body">
                  <FadePane paneKey={viewTab}>
                  {viewTab === "html" && <DocViewHTML doc={doc} />}
                  {viewTab === "md" && <DocViewMarkdown doc={doc} />}
                  </FadePane>
                </div>
              </div>
            </div>

            {/* ── Edit page (tabs: Overview / Source / HTML / Markdown) ── */}
            <div className="api-swipe-page api-swipe-page--edit">
              {visited('edit') && (
                <React.Fragment key={mmtFilePath}>
                  <PanelEditHeader
                    title="Edit Doc"
                    onBack={() => setPage('view')}
                    backTitle="Back to View"
                  >
                    <TabBar tabs={DOC_EDIT_TABS} value={tab} onChange={setTab} />
                  </PanelEditHeader>

                  <div className="panel-scroll">
                    <FadePane paneKey={tab}>
                    {tab === "overview" && (
                      <DocOverview doc={doc} update={update} />
                    )}

                    {tab === "source" && (
                      <DocSource doc={doc} update={update} />
                    )}
                    </FadePane>
                  </div>
                </React.Fragment>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Doc;
