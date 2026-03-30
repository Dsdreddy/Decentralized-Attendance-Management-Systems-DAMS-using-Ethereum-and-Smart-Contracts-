module.exports = {
  networks: {
    development: {
      host: "127.0.0.1", // Localhost
      port: 7545,        // Ganache's default port
      network_id: "5777" // <<< The most important line! Add this.
    },
  },

  compilers: {
    solc: {
      version: "0.8.19", // This must match the version in your Attendance.sol file
    }
  }
};