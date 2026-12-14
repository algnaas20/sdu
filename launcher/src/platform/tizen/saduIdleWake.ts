interface PrivateStream {
  close(): void;
  write(value: string): void;
}
interface PrivateFile {
  createFile(name: string): PrivateFile;
  openStream(mode: string, success: (stream: PrivateStream) => void, failure: () => void): void;
  resolve(name: string): PrivateFile;
}

// A wake request distinguishes a consumed remote key from launching another app.
export const markSaduIdleWake = (done: () => void): void => {
  const filesystem = (
    window as Window & {
      tizen?: {
        filesystem?: {
          resolve(path: string, success: (directory: PrivateFile) => void, failure: () => void, mode: string): void;
        };
      };
    }
  ).tizen?.filesystem;
  if (!filesystem) {
    done();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) {
      return;
    }
    finished = true;
    window.clearTimeout(timeout);
    done();
  };
  const timeout = window.setTimeout(finish, 1000);
  try {
    filesystem.resolve(
      "wgt-private",
      (directory) => {
        try {
          let file: PrivateFile;
          try {
            file = directory.createFile("wake-request");
          } catch {
            file = directory.resolve("wake-request");
          }
          file.openStream(
            "w",
            (stream) => {
              try {
                stream.write("wake");
                stream.close();
              } finally {
                finish();
              }
            },
            finish,
          );
        } catch {
          finish();
        }
      },
      finish,
      "rw",
    );
  } catch {
    finish();
  }
};
