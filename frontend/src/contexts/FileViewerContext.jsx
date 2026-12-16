import React, { createContext, useContext } from 'react';

const FileViewerContext = createContext({
  openFileViewer: () => {}
});

export function FileViewerProvider({ onOpenFile, children }) {
  return (
    <FileViewerContext.Provider value={{ openFileViewer: onOpenFile }}>
      {children}
    </FileViewerContext.Provider>
  );
}

export function useFileViewer() {
  return useContext(FileViewerContext);
}
