import chalk from 'chalk';
import winstonLogger from './winston.js';
type Chalk = typeof chalk;

type LogLevel =
  | 'debug'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'critical'
  | 'order'
  | 'cancel'
  | 'execution'
  | 'mmp'
  | 'wall'
  | 'data'
  | 'heartbeat'
  | 'latency'
  | 'health'
  | 'startup'
  | 'shutdown';

interface LogEntry {
  icon: string;
  color: Chalk;
}

const levels: Record<LogLevel, LogEntry> = {
  debug:     { icon: "🐛", color: chalk.gray },
  info:      { icon: "ℹ️", color: chalk.cyan },
  success:   { icon: "✅", color: chalk.green },
  warning:   { icon: "⚠️", color: chalk.yellow },
  error:     { icon: "❌", color: chalk.red },
  critical:  { icon: "💥", color: chalk.white },
  order:     { icon: "📩", color: chalk.magenta },
  cancel:    { icon: "🗑️", color: chalk.magentaBright },
  execution: { icon: "💰", color: chalk.greenBright },
  mmp:       { icon: "🎯", color: chalk.blueBright },
  wall:      { icon: "🧱", color: chalk.yellowBright },
  data:      { icon: "📊", color: chalk.whiteBright },
  heartbeat: { icon: "❤️", color: chalk.redBright },
  latency:   { icon: "⏱️", color: chalk.white },
  health:    { icon: "🩺", color: chalk.cyanBright },
  startup:   { icon: "🚀", color: chalk.blue },
  shutdown:  { icon: "🛑", color: chalk.redBright },
};

function log(level: LogLevel, message: string): void {
  const now = new Date().toISOString();
  const entry = levels[level] || levels.info;
  const { icon, color } = entry;
  console.log(`${chalk.dim(now)} ${color(`[${level.toUpperCase()}]`)}${icon}   ${message}`);
  winstonLogger.log(level, `${icon} ${message}`);
}

type Logger = {
  log: (level: LogLevel, message: string) => void;
} & {
  [K in LogLevel]: (msg: string) => void;
};

const logger: Logger = {
  log,
  ...Object.keys(levels).reduce((acc, lvl) => {
    const typedLevel = lvl as LogLevel;
    acc[typedLevel] = (msg: string) => log(typedLevel, msg);
    return acc;
  }, {} as Record<LogLevel, (msg: string) => void>)
};

export default logger;