import React, { createContext, useContext } from 'react';

const FileViewerContext = createContext({
  openFileViewer: () => {},
  openFile: () => {}
});

export function FileViewerProvider({ onOpenFile, children }) {
  return (
    <FileViewerContext.Provider value={{ openFileViewer: onOpenFile, openFile: onOpenFile }}>
      {children}
    </FileViewerContext.Provider>
  );
}

export function useFileViewer() {
  return useContext(FileViewerContext);
}
