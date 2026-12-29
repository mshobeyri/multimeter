/** Re-export shared tree label click helpers (suite panel API kept stable). */
export {
  bindTreeBoxClick,
  isOpenFileModifier,
  isTreeRowChromeTarget,
  TREE_VIEW_BOX_ROW_CLASS,
  fileLabelTitle as suiteFileLabelTitle,
  handleFileLabelActivate as handleSuiteFileLabelActivate,
} from '../../shared/treeLabelClick';
